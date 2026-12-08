
import { Db, MongoClient } from "mongodb";

let client: MongoClient | null = null;
let database: Db | null = null;

export const connectDB = async (): Promise<Db> => {
  try {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
      throw new Error("MONGODB_URI is missing from environment variables");
    }

    if (database) {
      return database;
    }

    client = new MongoClient(uri);

    await client.connect();

    database = client.db(process.env.DB_NAME || "wedplan");

    console.log("MongoDB connected successfully!");

    return database;
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
};
