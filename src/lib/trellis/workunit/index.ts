/**
 * WorkUnit — Durable task units with intent, constraints, progress, decisions,
 * evidence, and resume state. Persisted in the Trellis graph for cross-session
 * recovery and VCS tracking.
 *
 * @module webmcp/trellis/workunit
 */

export {
  workUnitOntology,
  workUnitCheckpointOntology,
  workUnitDecisionOntology,
  workUnitEvidenceOntology,
  workUnitConstraintOntology,
  workUnitAssumptionOntology,
  workUnitProgressOntology,
  workUnitOntologies,
  createWorkUnitId,
  createCheckpointId,
  createDecisionId,
  createEvidenceId,
  createConstraintId,
  createAssumptionId,
  createProgressId,
} from './ontology.js';
export { createWorkUnitPlugin } from './plugin.js';
export {
  WorkUnitManager,
  type WorkUnitData,
  type WorkUnitStatus,
  type WorkUnitCheckpointData,
  type WorkUnitDecisionData,
  type WorkUnitEvidenceData,
  type WorkUnitConstraintData,
  type WorkUnitAssumptionData,
  type WorkUnitProgressData,
  type WorkUnitDecisionKind,
  type WorkUnitConstraintType,
  type WorkUnitAssumptionStatus,
  type CreateWorkUnitOptions,
  type UpdateWorkUnitOptions,
} from './workunit-manager.js';