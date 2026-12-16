import { syncBusinessProfilesTask } from './syncBusinessProfiles'
import { runLinkCheckTask } from './linkChecker'
import { seoScanJob } from './seoScan'
import { processVideoTask, analyzeVideoFrameTask } from './videoProcessing'
import {
  generateNarrationScriptTask,
  generateNarrationAudioTask,
  assembleNarrationAudioTask,
  renderNarratedVideoTask,
} from './videoNarration'
import { ingestTrellisPlantsTask } from './ingestTrellisPlants'
import { reviewTrellisPlantsTask } from './reviewTrellisPlants'

export const tasks = [
  syncBusinessProfilesTask,
  runLinkCheckTask,
  seoScanJob,
  processVideoTask,
  analyzeVideoFrameTask,
  generateNarrationScriptTask,
  generateNarrationAudioTask,
  assembleNarrationAudioTask,
  renderNarratedVideoTask,
  ingestTrellisPlantsTask,
  reviewTrellisPlantsTask,
]
