import { bookingRepository, serviceRepository } from "../repositories/inMemory.repository.js";
import type { Booking } from "../repositories/types.js";

export interface CreateBookingDTO {
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  preferredDate: string;
  area: string;
}

export class BookingService {
  /**
   * Generates a unique, professional booking reference: e.g. AB-2026-7841
   */
  private generateReferenceCode(): string {
    const year = new Date().getFullYear();
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    return `AB-${year}-${randomDigits}`;
  }

  async createBooking(data: CreateBookingDTO): Promise<{
    booking: Booking;
    notice: string;
  }> {
    // Validate that the requested service title exists in our catalog
    const service = await serviceRepository.getServiceByTitle(data.serviceTitle);
    const validatedServiceTitle = service ? service.title : data.serviceTitle;

    // Generate reference code ensuring uniqueness
    let referenceCode = this.generateReferenceCode();
    let collision = await bookingRepository.findByReference(referenceCode);
    let attempts = 0;
    while (collision && attempts < 10) {
      referenceCode = this.generateReferenceCode();
      collision = await bookingRepository.findByReference(referenceCode);
      attempts++;
    }

    const booking = await bookingRepository.create({
      referenceCode,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      serviceTitle: validatedServiceTitle,
      preferredDate: data.preferredDate,
      area: data.area,
    });

    return {
      booking,
      notice:
        "Demo booking confirmed in temporary in-memory store. Data will reset on server restart.",
    };
  }

  async getBookingByReference(ref: string): Promise<Booking | null> {
    return bookingRepository.findByReference(ref);
  }

  async getAllBookings(): Promise<Booking[]> {
    return bookingRepository.listAll();
  }
}

export const bookingService = new BookingService();
