import type {
  ActivityEvent,
  Agent,
  Complaint,
  GovernanceState,
  Investigation,
  LotCarton,
  ScanAssessment,
  ScanInput,
  ScanRecorded,
  ScanSubmission,
  InvestigationSummary,
  Me,
  MilkBatch,
  NewComplaint,
  Overview,
  PageOf,
  Participant,
  ProductionLot,
  QualityTest,
  RiskLevel,
  Role,
  Shipment,
  Verification,
} from './schemas'

export type PageQuery = { page?: number; pageSize?: number }

export type ComplaintFiles = { photo?: File | Blob | null; invoice?: File | Blob | null }

/**
 * Everything the frontend needs from Omkar's backend.
 * `httpApi` implements it against the live API; `demoApi` against labelled fixtures.
 * Pages never import an implementation directly, only this interface via `api`.
 */
export interface MilkChainApi {
  readonly kind: 'live' | 'demo'

  verifyPackage(packageId: string, opts?: { token?: string | null }): Promise<Verification>

  submitComplaint(input: NewComplaint, files: ComplaintFiles): Promise<Complaint>
  getComplaint(id: string): Promise<Complaint>
  listComplaints(q: PageQuery & { caseId?: string }): Promise<PageOf<Complaint>>

  getMe(address: string): Promise<Me>

  listParticipants(q: PageQuery & { role?: Role; risk?: RiskLevel; area?: string }): Promise<PageOf<Participant>>
  getParticipant(id: string): Promise<Participant>

  listBatches(q: PageQuery & { collectionCentreId?: string; farmerId?: string }): Promise<PageOf<MilkBatch>>
  listQualityTests(q: PageQuery & { batchId?: string }): Promise<PageOf<QualityTest>>
  listLots(q: PageQuery & { processorId?: string }): Promise<PageOf<ProductionLot>>
  getLot(id: string): Promise<ProductionLot>
  listShipments(q: PageQuery & { participantId?: string; status?: Shipment['status'] }): Promise<PageOf<Shipment>>
  /** Cartons of a production lot with their package identities. `aroundPackageId` starts the page at that package's carton. */
  listLotCartons(lotId: string, q: PageQuery & { aroundPackageId?: string }): Promise<PageOf<LotCarton>>

  /**
   * Counterfeit Lab only: submits a SIMULATED scan and returns the duplicate-identity assessment.
   * Demo adapter only; the live adapter refuses, so the lab can never write to production records.
   */
  recordScan(packageId: string, scan: ScanInput): Promise<ScanAssessment>
  /** Records a consumer's real verification of a package (POST /scans) and reports whether it counted. */
  submitScan(packageId: string, scan: ScanSubmission): Promise<ScanRecorded>

  getOverview(): Promise<Overview>
  listInvestigations(q: PageQuery & { risk?: InvestigationSummary['risk']; status?: InvestigationSummary['status'] }): Promise<PageOf<InvestigationSummary>>
  getInvestigation(caseId: string): Promise<Investigation>

  listAgents(): Promise<Agent[]>
  getGovernance(): Promise<GovernanceState>
  listActivity(q: PageQuery & { type?: ActivityEvent['type']; provenance?: ActivityEvent['provenance'] }): Promise<PageOf<ActivityEvent>>

  /** Demo adapter only: forget simulated scans so the walkthrough can be replayed. */
  resetDemo?(): Promise<void>
}

export type ApiErrorKind = 'config' | 'network' | 'http' | 'not_found' | 'contract' | 'timeout'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number
  readonly endpoint?: string
  /** Backend error code (docs/API.md "Errors"), e.g. ens_unavailable. */
  readonly code?: string
  /** Field-level validation problems from a 400; `path` is the payload field name. */
  readonly issues?: { path: string; message: string }[]
  constructor(kind: ApiErrorKind, message: string, opts: { status?: number; endpoint?: string; code?: string; issues?: { path: string; message: string }[] } = {}) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = opts.status
    this.endpoint = opts.endpoint
    this.code = opts.code
    this.issues = opts.issues
  }
}
