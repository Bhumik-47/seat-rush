import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { connectRedis, getRedis } from '../src/config/redis.js';
import { getKafka, ensureKafkaTopics, TOPICS } from '../src/config/kafka.js';
import { Booking } from '../src/models/Booking.js';
import { Seat } from '../src/models/Seat.js';

const GROUP_ID = process.env.KAFKA_GROUP_ID || 'seat-rush-booking-workers';

async function startWorker() {
  await connectDB();
  await connectRedis();
  await ensureKafkaTopics();

  const redis = getRedis();
  const kafka = getKafka();
  const producer = kafka.producer();
  const consumer = kafka.consumer({ groupId: GROUP_ID });

  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: TOPICS.BOOKINGS, fromBeginning: false });

  console.log(
    `[Kafka Worker] Connected. Group "${GROUP_ID}" consuming "${TOPICS.BOOKINGS}" -> MongoDB bulkWrite, "${TOPICS.ISSUED}", "${TOPICS.DLQ}".`
  );

  await consumer.run({
    eachBatchAutoResolve: true,
    eachBatch: async ({ batch, resolveOffset, heartbeat, isRunning, isStale }) => {
      if (!isRunning() || isStale()) return;

      const bookingOps = [];
      const seatOps = [];
      const issuedMessages = [];
      const dlqMessages = [];
      const validMessages = [];

      for (const message of batch.messages) {
        const raw = message.value ? message.value.toString() : '';
        try {
          const payload = JSON.parse(raw);
          const {
            eventId,
            seatCode,
            userId,
            userName,
            userEmail,
            bookingRef,
            amount,
            confirmedAt,
          } = payload;

          if (
            !eventId ||
            !mongoose.Types.ObjectId.isValid(eventId) ||
            !seatCode ||
            !userId
          ) {
            throw new Error('Missing or invalid booking payload fields');
          }

          const eventObjId = new mongoose.Types.ObjectId(eventId);
          const normalizedCode = String(seatCode).trim().toUpperCase();

          bookingOps.push({
            updateOne: {
              filter: { eventId: eventObjId, seatCode: normalizedCode },
              update: {
                $setOnInsert: {
                  eventId: eventObjId,
                  seatCode: normalizedCode,
                  userId: String(userId),
                  userName: String(userName || ''),
                  userEmail: String(userEmail || ''),
                  bookingRef: String(bookingRef || `SR-${normalizedCode}`),
                  amount: Number(amount || 0),
                  status: 'CONFIRMED',
                  createdAt: confirmedAt ? new Date(confirmedAt) : new Date(),
                },
              },
              upsert: true,
            },
          });

          seatOps.push({
            updateOne: {
              filter: { eventId: eventObjId, seatCode: normalizedCode },
              update: {
                $set: {
                  status: 'BOOKED',
                  lockedBy: null,
                  lockExpiresAt: null,
                },
              },
            },
          });

          issuedMessages.push({
            key: `${eventId}:${normalizedCode}`,
            value: JSON.stringify({
              bookingRef: bookingRef || `SR-${normalizedCode}`,
              ticketCode: `TKT-${bookingRef || Date.now().toString(36).toUpperCase()}`,
              eventId,
              seatCode: normalizedCode,
              userId: String(userId),
              issuedAt: new Date().toISOString(),
            }),
          });

          validMessages.push(message);
        } catch (parseErr) {
          dlqMessages.push({
            key: message.key ? message.key.toString() : 'invalid',
            value: JSON.stringify({
              error: parseErr.message,
              rawPayload: raw,
              failedAt: new Date().toISOString(),
            }),
          });
          resolveOffset(message.offset);
        }
      }

      if (bookingOps.length > 0) {
        try {
          await Promise.all([
            Booking.bulkWrite(bookingOps, { ordered: false }),
            Seat.bulkWrite(seatOps, { ordered: false }),
          ]);

          if (issuedMessages.length > 0) {
            await producer.send({
              topic: TOPICS.ISSUED,
              messages: issuedMessages,
            });
          }

          await redis
            .multi()
            .incrby('telemetry:kafka:processed', bookingOps.length)
            .incrby('telemetry:kafka:issued', issuedMessages.length)
            .exec();

          for (const msg of validMessages) {
            resolveOffset(msg.offset);
          }
        } catch (dbErr) {
          console.error('[Kafka Worker] Batch DB error, routing to DLQ:', dbErr.message);
          for (const msg of validMessages) {
            dlqMessages.push({
              key: msg.key ? msg.key.toString() : 'db-error',
              value: JSON.stringify({
                error: dbErr.message,
                rawPayload: msg.value ? msg.value.toString() : '',
                failedAt: new Date().toISOString(),
              }),
            });
            resolveOffset(msg.offset);
          }
        }
      }

      if (dlqMessages.length > 0) {
        await producer.send({
          topic: TOPICS.DLQ,
          messages: dlqMessages,
        });
        await redis.incrby('telemetry:kafka:dlq', dlqMessages.length);
      }

      await heartbeat();
    },
  });

  const shutdown = async () => {
    console.log('[Kafka Worker] Shutting down gracefully...');
    await consumer.disconnect().catch(() => {});
    await producer.disconnect().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWorker().catch((err) => {
  console.error('[Kafka Worker] Fatal error:', err);
  process.exit(1);
});
