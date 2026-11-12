import { isDatabaseConfigured } from "../db/client.js";
import {
  inMemoryUserRepository,
  inMemoryBookingRepository,
  inMemoryContactRepository,
  serviceRepository,
} from "./inMemory.repository.js";
import {
  postgresUserRepository,
  postgresBookingRepository,
  postgresContactRepository,
} from "./postgres.repository.js";
import type {
  IBookingRepository,
  IContactRepository,
  IServiceRepository,
  IUserRepository,
} from "./types.js";

// Active repository delegates: dynamically use PostgreSQL when DATABASE_URL is present, or In-Memory fallback
export const userRepository: IUserRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresUserRepository.create(data)
      : inMemoryUserRepository.create(data),
  findByPhone: (phone) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findByPhone(phone)
      : inMemoryUserRepository.findByPhone(phone),
  findByEmail: (email) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findByEmail(email)
      : inMemoryUserRepository.findByEmail(email),
  findByIdentifier: (id) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findByIdentifier(id)
      : inMemoryUserRepository.findByIdentifier(id),
  findById: (id) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findById(id)
      : inMemoryUserRepository.findById(id),
};

export const bookingRepository: IBookingRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.create(data)
      : inMemoryBookingRepository.create(data),
  findByReference: (ref) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.findByReference(ref)
      : inMemoryBookingRepository.findByReference(ref),
  listAll: () =>
    isDatabaseConfigured()
      ? postgresBookingRepository.listAll()
      : inMemoryBookingRepository.listAll(),
};

export const contactRepository: IContactRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresContactRepository.create(data)
      : inMemoryContactRepository.create(data),
  listAll: () =>
    isDatabaseConfigured()
      ? postgresContactRepository.listAll()
      : inMemoryContactRepository.listAll(),
};

export { serviceRepository };
export * from "./types.js";
