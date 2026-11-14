import { careRecipientRepository } from "../repositories/index.js";
import {
  APPROVED_CARE_RELATIONSHIPS,
  type CareRecipient,
  type CareRelationship,
  type RecipientGender,
} from "../repositories/types.js";

export interface CreateCareRecipientInput {
  fullName: string;
  relationship: CareRelationship;
  gender: RecipientGender | string;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
}

export interface UpdateCareRecipientInput {
  fullName?: string;
  relationship?: CareRelationship;
  gender?: RecipientGender | string;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address?: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
  isActive?: boolean;
}

function sanitizePlainText(val?: string | null): string | null {
  if (!val) return null;
  // Strip dangerous html/script tags and trim
  const cleaned = val.replace(/<[^>]*>/g, "").trim();
  return cleaned.length > 0 ? cleaned : null;
}

export class CareRecipientService {
  /**
   * Creates a new Care Recipient owned by the authenticated Client.
   * Client ID is strictly derived from the authenticated server context.
   */
  async createCareRecipient(
    authenticatedClientId: string,
    input: CreateCareRecipientInput,
  ): Promise<CareRecipient> {
    if (!authenticatedClientId || authenticatedClientId.trim().length === 0) {
      const err: any = new Error("Unauthorized: Client authentication is required.");
      err.status = 401;
      throw err;
    }

    // Relationship check constraint validation
    if (!APPROVED_CARE_RELATIONSHIPS.includes(input.relationship as CareRelationship)) {
      const err: any = new Error(
        `Invalid relationship: "${input.relationship}". Allowed relationships are: ${APPROVED_CARE_RELATIONSHIPS.join(", ")}.`,
      );
      err.status = 400;
      throw err;
    }

    // DOB & Approximate Age mutual exclusivity rule:
    // If DOB is present, approximateAge must be NULL.
    const dob = input.dateOfBirth && input.dateOfBirth.trim().length > 0 ? input.dateOfBirth.trim() : null;
    const age = dob
      ? null
      : input.approximateAge !== undefined && input.approximateAge !== null
      ? Number(input.approximateAge)
      : null;

    return careRecipientRepository.create({
      clientId: authenticatedClientId,
      fullName: input.fullName.trim(),
      relationship: input.relationship,
      gender: input.gender,
      dateOfBirth: dob,
      approximateAge: age,
      primaryPhone: input.primaryPhone ? input.primaryPhone.trim() : null,
      address: input.address.trim(),
      emergencyContactName: input.emergencyContactName ? input.emergencyContactName.trim() : null,
      emergencyContactPhone: input.emergencyContactPhone ? input.emergencyContactPhone.trim() : null,
      specialInstructions: sanitizePlainText(input.specialInstructions),
      isActive: true,
    });
  }

  /**
   * Lists all care recipients belonging to the authenticated client (including inactive).
   */
  async listMyCareRecipients(authenticatedClientId: string): Promise<CareRecipient[]> {
    if (!authenticatedClientId) return [];
    return careRecipientRepository.findByClientId(authenticatedClientId);
  }

  /**
   * Lists only active care recipients belonging to the authenticated client.
   * Inactive recipients are excluded so they cannot be selected for new bookings.
   */
  async listMyActiveCareRecipients(authenticatedClientId: string): Promise<CareRecipient[]> {
    if (!authenticatedClientId) return [];
    return careRecipientRepository.findActiveByClientId(authenticatedClientId);
  }

  /**
   * Gets a specific care recipient belonging to the authenticated client.
   * Enforces strict multi-tenant ownership: returns 404 for foreign or non-existent recipients.
   */
  async getCareRecipientById(
    authenticatedClientId: string,
    recipientId: string,
  ): Promise<CareRecipient> {
    if (!authenticatedClientId || !recipientId) {
      const err: any = new Error("Care recipient not found.");
      err.status = 404;
      throw err;
    }

    const recipient = await careRecipientRepository.findByIdAndClientId(
      recipientId,
      authenticatedClientId,
    );
    if (!recipient) {
      const err: any = new Error("Care recipient not found.");
      err.status = 404;
      throw err;
    }

    return recipient;
  }

  /**
   * Updates an existing care recipient belonging to the authenticated client.
   * Client ownership is strictly enforced. ID and Client ID cannot be modified.
   */
  async updateCareRecipient(
    authenticatedClientId: string,
    recipientId: string,
    input: UpdateCareRecipientInput,
  ): Promise<CareRecipient> {
    const existing = await this.getCareRecipientById(authenticatedClientId, recipientId);

    // Relationship check constraint validation
    if (
      input.relationship !== undefined &&
      !APPROVED_CARE_RELATIONSHIPS.includes(input.relationship as CareRelationship)
    ) {
      const err: any = new Error(
        `Invalid relationship: "${input.relationship}". Allowed relationships are: ${APPROVED_CARE_RELATIONSHIPS.join(", ")}.`,
      );
      err.status = 400;
      throw err;
    }

    // DOB & Approximate Age consistency
    let dob = existing.dateOfBirth;
    let age = existing.approximateAge;

    if (input.dateOfBirth !== undefined) {
      dob = input.dateOfBirth && input.dateOfBirth.trim().length > 0 ? input.dateOfBirth.trim() : null;
      if (dob) {
        age = null;
      } else if (input.approximateAge !== undefined) {
        age = input.approximateAge !== null ? Number(input.approximateAge) : null;
      }
    } else if (input.approximateAge !== undefined) {
      if (dob) {
        age = null; // DOB takes precedence
      } else {
        age = input.approximateAge !== null ? Number(input.approximateAge) : null;
      }
    }

    const updated = await careRecipientRepository.update(recipientId, authenticatedClientId, {
      fullName: input.fullName !== undefined ? input.fullName.trim() : undefined,
      relationship: input.relationship,
      gender: input.gender,
      dateOfBirth: dob,
      approximateAge: age,
      primaryPhone: input.primaryPhone !== undefined ? (input.primaryPhone ? input.primaryPhone.trim() : null) : undefined,
      address: input.address !== undefined ? input.address.trim() : undefined,
      emergencyContactName:
        input.emergencyContactName !== undefined
          ? input.emergencyContactName
            ? input.emergencyContactName.trim()
            : null
          : undefined,
      emergencyContactPhone:
        input.emergencyContactPhone !== undefined
          ? input.emergencyContactPhone
            ? input.emergencyContactPhone.trim()
            : null
          : undefined,
      specialInstructions:
        input.specialInstructions !== undefined
          ? sanitizePlainText(input.specialInstructions)
          : undefined,
      isActive: input.isActive,
    });

    if (!updated) {
      const err: any = new Error("Care recipient not found.");
      err.status = 404;
      throw err;
    }

    return updated;
  }

  /**
   * Soft-deletes a care recipient belonging to the authenticated client.
   * Never hard-deletes; sets is_active = FALSE to preserve historical booking references.
   */
  async softDeleteCareRecipient(
    authenticatedClientId: string,
    recipientId: string,
  ): Promise<boolean> {
    // Assert existence and ownership first
    await this.getCareRecipientById(authenticatedClientId, recipientId);

    const success = await careRecipientRepository.softDelete(
      recipientId,
      authenticatedClientId,
    );
    if (!success) {
      const err: any = new Error("Care recipient not found.");
      err.status = 404;
      throw err;
    }

    return true;
  }
}

export const careRecipientService = new CareRecipientService();
