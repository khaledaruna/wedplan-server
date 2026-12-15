import { ObjectId, type Document } from "mongodb";

export type BookingStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "cancelled";

export interface Booking extends Document {
  _id?: ObjectId;
  serviceId: ObjectId;
  vendorId: string;
  customerId: string;
  eventDate: Date;
  eventLocation: string;
  message: string;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
}