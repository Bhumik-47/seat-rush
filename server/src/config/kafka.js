import { Kafka, logLevel } from 'kafkajs';

export const TOPICS = {
  BOOKINGS: 'ticket-bookings',
  ISSUED: 'ticket-issued',
  DLQ: 'bookings-dlq',
};

let kafkaInstance = null;
let producerInstance = null;
let producerConnected = false;

export function getKafka() {
  if (!kafkaInstance) {
    const brokers = (process.env.KAFKA_BROKERS || '127.0.0.1:9092')
      .split(',')
      .map((b) => b.trim())
      .filter(Boolean);

    kafkaInstance = new Kafka({
      clientId: process.env.KAFKA_CLIENT_ID || 'seat-rush',
      brokers,
      logLevel: logLevel.WARN,
    });
  }
  return kafkaInstance;
}

export async function ensureKafkaTopics() {
  const admin = getKafka().admin();
  await admin.connect();
  try {
    const existing = await admin.listTopics();
    const toCreate = [];
    if (!existing.includes(TOPICS.BOOKINGS)) {
      toCreate.push({ topic: TOPICS.BOOKINGS, numPartitions: 3, replicationFactor: 1 });
    }
    if (!existing.includes(TOPICS.ISSUED)) {
      toCreate.push({ topic: TOPICS.ISSUED, numPartitions: 3, replicationFactor: 1 });
    }
    if (!existing.includes(TOPICS.DLQ)) {
      toCreate.push({ topic: TOPICS.DLQ, numPartitions: 1, replicationFactor: 1 });
    }
    if (toCreate.length > 0) {
      await admin.createTopics({ topics: toCreate, waitForLeaders: true });
    }
  } finally {
    await admin.disconnect();
  }
}

export async function getProducer() {
  if (!producerInstance) {
    producerInstance = getKafka().producer({
      allowAutoTopicCreation: true,
    });
  }
  if (!producerConnected) {
    await producerInstance.connect();
    producerConnected = true;
  }
  return producerInstance;
}

export async function getKafkaConsumerLag() {
  const groupId = process.env.KAFKA_GROUP_ID || 'seat-rush-booking-workers';
  const admin = getKafka().admin();
  try {
    await admin.connect();
    const [topicOffsets, groupOffsets] = await Promise.all([
      admin.fetchTopicOffsets(TOPICS.BOOKINGS),
      admin.fetchOffsets({ groupId, topics: [TOPICS.BOOKINGS] }),
    ]);

    const committedByPartition = new Map();
    const topicEntry = groupOffsets.find((t) => t.topic === TOPICS.BOOKINGS);
    if (topicEntry) {
      for (const p of topicEntry.partitions) {
        const committed = Number(p.offset);
        committedByPartition.set(p.partition, committed >= 0 ? committed : 0);
      }
    }

    let totalLag = 0;
    for (const tp of topicOffsets) {
      const high = Number(tp.high || 0);
      const committed = committedByPartition.get(tp.partition) ?? 0;
      totalLag += Math.max(0, high - committed);
    }
    return totalLag;
  } catch {
    return 0;
  } finally {
    await admin.disconnect().catch(() => {});
  }
}
