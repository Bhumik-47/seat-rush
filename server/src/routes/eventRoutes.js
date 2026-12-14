import { Router } from 'express';
import {
  listEvents,
  getEventSeats,
  lockSeat,
  confirmSeat,
  getEventBookings,
  getEventTelemetry,
  resetEvent,
} from '../controllers/eventController.js';

const router = Router();

router.get('/', listEvents);
router.get('/:id/seats', getEventSeats);
router.post('/:id/lock', lockSeat);
router.post('/:id/confirm', confirmSeat);
router.get('/:id/bookings', getEventBookings);
router.get('/:id/telemetry', getEventTelemetry);
router.post('/:id/reset', resetEvent);

export default router;
