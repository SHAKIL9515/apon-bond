import { userRepository } from "../repositories/index.js";
import type { UpdateClientProfileDTO } from "../repositories/types.js";

export interface ClientProfileData {
  id: string;
  uniqueId: string;
  fullName: string;
  phone: string;
  email?: string;
  role: string;
  isActive: boolean;
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  profilePictureUrl?: string | null;
  createdAt: Date;
}

export class ClientProfileService {
  /**
   * Retrieves the authenticated client's profile.
   * Strips password hash and returns clean domain projection.
   */
  async getClientProfile(authenticatedClientId: string): Promise<ClientProfileData> {
    if (!authenticatedClientId) {
      const err: any = new Error("Unauthorized: Client authentication is required.");
      err.status = 401;
      throw err;
    }

    const user = await userRepository.findById(authenticatedClientId);
    if (!user) {
      const err: any = new Error("Client account not found.");
      err.status = 404;
      throw err;
    }

    return {
      id: user.id,
      uniqueId: user.uniqueId,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      address: user.address || null,
      emergencyContactName: user.emergencyContactName || null,
      emergencyContactPhone: user.emergencyContactPhone || null,
      profilePictureUrl: user.profilePictureUrl || null,
      createdAt: user.createdAt,
    };
  }

  /**
   * Updates editable profile fields for the authenticated client.
   * Role, unique ID, password hash, and account status are strictly immutable.
   */
  async updateClientProfile(
    authenticatedClientId: string,
    data: UpdateClientProfileDTO,
  ): Promise<ClientProfileData> {
    if (!authenticatedClientId) {
      const err: any = new Error("Unauthorized: Client authentication is required.");
      err.status = 401;
      throw err;
    }

    const existing = await userRepository.findById(authenticatedClientId);
    if (!existing) {
      const err: any = new Error("Client account not found.");
      err.status = 404;
      throw err;
    }

    const updated = await userRepository.updateClientProfile(authenticatedClientId, {
      address: data.address !== undefined ? (data.address ? data.address.trim() : null) : undefined,
      emergencyContactName:
        data.emergencyContactName !== undefined
          ? data.emergencyContactName
            ? data.emergencyContactName.trim()
            : null
          : undefined,
      emergencyContactPhone:
        data.emergencyContactPhone !== undefined
          ? data.emergencyContactPhone
            ? data.emergencyContactPhone.trim()
            : null
          : undefined,
    });

    if (!updated) {
      const err: any = new Error("Failed to update client profile.");
      err.status = 500;
      throw err;
    }

    return {
      id: updated.id,
      uniqueId: updated.uniqueId,
      fullName: updated.fullName,
      phone: updated.phone,
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
      address: updated.address || null,
      emergencyContactName: updated.emergencyContactName || null,
      emergencyContactPhone: updated.emergencyContactPhone || null,
      profilePictureUrl: updated.profilePictureUrl || null,
      createdAt: updated.createdAt,
    };
  }

  /**
   * Sets or clears the client's profile picture URL.
   */
  async updateProfilePicture(
    authenticatedClientId: string,
    profilePictureUrl: string | null,
  ): Promise<ClientProfileData> {
    if (!authenticatedClientId) {
      const err: any = new Error("Unauthorized: Client authentication is required.");
      err.status = 401;
      throw err;
    }

    const existing = await userRepository.findById(authenticatedClientId);
    if (!existing) {
      const err: any = new Error("Client account not found.");
      err.status = 404;
      throw err;
    }

    const updated = await userRepository.updateProfilePicture(authenticatedClientId, profilePictureUrl);
    if (!updated) {
      const err: any = new Error("Failed to update profile picture.");
      err.status = 500;
      throw err;
    }

    return {
      id: updated.id,
      uniqueId: updated.uniqueId,
      fullName: updated.fullName,
      phone: updated.phone,
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
      address: updated.address || null,
      emergencyContactName: updated.emergencyContactName || null,
      emergencyContactPhone: updated.emergencyContactPhone || null,
      profilePictureUrl: updated.profilePictureUrl || null,
      createdAt: updated.createdAt,
    };
  }
}

export const clientProfileService = new ClientProfileService();
