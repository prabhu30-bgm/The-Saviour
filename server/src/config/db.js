const mongoose = require('mongoose');

const globalCache = global;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!globalCache.__mongooseConnPromise) {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/disaster_response';
    globalCache.__mongooseConnPromise = mongoose.connect(uri).then((conn) => {
      console.log(`MongoDB Connected: ${conn.connection.host}`);
      return conn;
    }).catch((error) => {
      globalCache.__mongooseConnPromise = null;
      throw error;
    });
  }

  try {
    return await globalCache.__mongooseConnPromise;
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    if (!process.env.VERCEL) {
      process.exit(1);
    }
    throw error;
  }
};

module.exports = connectDB;
