import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { userRouter } from './user.routes.js';
import { classRouter } from './class.routes.js';
import { roomRouter } from './room.routes.js';
import { sessionRouter } from './session.routes.js';

export const apiRouter = Router();

apiRouter.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'studio-booking-api' });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/classes', classRouter);
apiRouter.use('/rooms', roomRouter);
apiRouter.use('/sessions', sessionRouter);
