import mongoose from 'mongoose';

export async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seat_rush';
  await mongoose.connect(uri, {
    maxPoolSize: 100,
    serverSelectionTimeoutMS: 5000,
  });
  return mongoose.connection;
}
