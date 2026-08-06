import mongoose from 'mongoose';

export async function connectDB() {
  try {
    const mongouri = process.env.MONGODB_URI;
    if (!mongouri) {
      throw new Error("MONGO_URI is required in the environment variables.");
    }
   const conn =await mongoose.connect(mongouri);
    console.log("MongoDB Connected:", conn.connection.host);
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
    process.exit(1);
  }
}