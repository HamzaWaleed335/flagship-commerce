
import { TenantMembershipRepository } from "./tenant-membership.repository.js";

export class TenantMembershipService {
  constructor(
    private readonly membershipRepository =
      new TenantMembershipRepository()
  ) {}

  async isActiveMember(
    userId: string,
    tenantId: string
  ): Promise<boolean> {
    const membership =
      await this.membershipRepository.findMembership(
        userId,
        tenantId
      );

    return membership?.status === "active";
  }
}
