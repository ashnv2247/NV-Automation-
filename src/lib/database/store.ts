import { createDevSeedState } from "./seed-data";
import {
  AgentCredentialRecord,
  AgentRecord,
  AgentRunRecord,
  AuditLogRecord,
  ContentItemRecord,
  ContentReviewRecord,
  ContentRevisionRecord,
  ExternalContentMappingRecord,
  LookupItem,
  MediaAssetRecord,
  NotificationRecord,
  ProfileRecord,
  PublicationAttemptRecord,
  PublicationDestinationRecord,
  PublicationJobRecord,
  RoleRecord,
  WorkflowApprovalPolicyRecord,
  WorkflowRecord
} from "@/types/domain";

export interface IdempotencyRecord {
  actor_key: string;
  idempotency_key: string;
  endpoint: string;
  request_hash: string;
  response_status: number;
  response_body: unknown;
  created_at: string;
}

export interface OpsStoreState {
  roles: RoleRecord[];
  profiles: ProfileRecord[];
  workflows: WorkflowRecord[];
  approvalPolicies: WorkflowApprovalPolicyRecord[];
  agents: AgentRecord[];
  agentCredentials: AgentCredentialRecord[];
  destinations: PublicationDestinationRecord[];
  eventTypes: LookupItem[];
  eventCategories: LookupItem[];
  businessCategories: LookupItem[];
  offerTypes: LookupItem[];
  contentItems: ContentItemRecord[];
  revisions: ContentRevisionRecord[];
  reviews: ContentReviewRecord[];
  mediaAssets: MediaAssetRecord[];
  publicationJobs: PublicationJobRecord[];
  publicationAttempts: PublicationAttemptRecord[];
  externalMappings: ExternalContentMappingRecord[];
  runs: AgentRunRecord[];
  auditLogs: AuditLogRecord[];
  notifications: NotificationRecord[];
  idempotencyKeys: IdempotencyRecord[];
}

class MemoryOpsStore {
  public state: OpsStoreState;

  constructor() {
    this.state = this.buildInitialState();
  }

  private buildInitialState(): OpsStoreState {
    const seed = createDevSeedState();
    const cleanStart = process.env.OPS_CLEAN_START === "true";
    if (cleanStart) {
      return {
        ...seed,
        contentItems: [],
        revisions: [],
        reviews: [],
        publicationJobs: [],
        publicationAttempts: [],
        externalMappings: [],
        runs: [],
        auditLogs: [],
        notifications: [],
        agentCredentials: [],
        mediaAssets: [],
        idempotencyKeys: []
      };
    }
    return {
      ...seed,
      agentCredentials: [],
      mediaAssets: [],
      idempotencyKeys: []
    };
  }

  public reset(): void {
    this.state = this.buildInitialState();
  }
}

const globalForStore = globalThis as unknown as { __museOpsStore?: MemoryOpsStore };

export function getOpsStore(): MemoryOpsStore {
  if (!globalForStore.__museOpsStore) {
    globalForStore.__museOpsStore = new MemoryOpsStore();
  }
  return globalForStore.__museOpsStore;
}
