import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import {
  listEvents,
  getEventSeats,
  lockSeat,
  unlockSeat,
  confirmSeat,
  getEventBookings,
  getEventTelemetry,
  resetEvent,
} from '../controllers/eventController.js';

const router = Router();

router.get('/', listEvents);
router.get('/:id/seats', getEventSeats);
router.post('/:id/lock', optionalAuth, lockSeat);
router.post('/:id/unlock', optionalAuth, unlockSeat);
router.post('/:id/confirm', optionalAuth, confirmSeat);
router.get('/:id/bookings', getEventBookings);
router.get('/:id/telemetry', getEventTelemetry);
router.post('/:id/reset', resetEvent);

export default router;
