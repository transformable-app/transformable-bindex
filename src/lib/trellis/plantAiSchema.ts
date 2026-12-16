import { z } from 'zod'

export const plantAIItem = z.object({
  name: z.string().min(2).max(80), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  botanicalName: z.string().max(100).optional(), icon: z.string().max(8).optional(), familySlug: z.string().optional(),
  type: z.enum(['vegetable', 'herb', 'flower', 'fruit', 'tree', 'shrub']),
  sunlight: z.enum(['full-sun', 'partial', 'shade']), sunHoursRequired: z.number().min(0).max(16),
  spacingIn: z.number().min(1).max(240), rowSpacingIn: z.number().min(1).max(360), depthIn: z.number().min(0).max(24),
  daysToMaturityMin: z.number().int().min(1).max(2000), daysToMaturityMax: z.number().int().min(1).max(2000),
  plantingMethod: z.enum(['direct-sow', 'transplant', 'indoor-start']), zonesMin: z.number().min(1).max(13), zonesMax: z.number().min(1).max(13),
  waterNeeds: z.enum(['low', 'medium', 'high']), wateringIntervalDays: z.number().min(1).max(30), soilPHMin: z.number().min(3).max(10), soilPHMax: z.number().min(3).max(10),
  soilNotes: z.string().max(500), storageLife: z.string().max(200), summary: z.string().max(600), careTip: z.string().max(400),
  pests: z.array(z.object({ name: z.string(), prevention: z.string() })).max(8),
  commonProblems: z.array(z.object({ symptom: z.string(), remedy: z.string() })).max(8),
  preservingIdeas: z.array(z.string()).max(8), companionSlugs: z.array(z.string()).max(12), avoidSlugs: z.array(z.string()).max(12),
  heatZones: z.string().optional(), coldHardiness: z.string().optional(),
}).refine((p) => p.daysToMaturityMin <= p.daysToMaturityMax && p.zonesMin <= p.zonesMax && p.soilPHMin <= p.soilPHMax)

export const plantsAIResponse = z.object({ plants: z.array(z.unknown()).max(20) })
export const plantAIReview = z.object({ slug: z.string(), verdict: z.enum(['looks-accurate', 'updated', 'needs-attention']), confidence: z.enum(['high', 'medium', 'low']), opinion: z.string().max(1200), notesForNextReview: z.string().max(1200), changesSummary: z.string().max(800), updates: z.record(z.string(), z.unknown()).optional() })
export const plantAIReviewResponse = z.object({ reviews: z.array(z.unknown()).max(10) })
export const plantBatchPresets = [
  { key: 'warm-season-vegetables', label: 'Warm-season vegetables', prompt: 'Add uncommon and widely grown warm season vegetables suitable for temperate home gardens.' },
  { key: 'cool-season-vegetables', label: 'Cool-season vegetables', prompt: 'Add cool season vegetables and brassicas suitable for temperate home gardens.' },
  { key: 'herbs', label: 'Culinary herbs', prompt: 'Add culinary and tea herbs suitable for home gardens.' },
  { key: 'fruit-and-berries', label: 'Fruit and berries', prompt: 'Add berry bushes and small fruit crops suitable for home gardens.' },
  { key: 'flowers', label: 'Edible and pollinator flowers', prompt: 'Add edible and beneficial pollinator flowers for vegetable gardens.' },
  { key: 'trees-and-shrubs', label: 'Fruit trees and shrubs', prompt: 'Add temperate fruit and nut trees and productive shrubs.' },
  { key: 'perennials', label: 'Perennial crops', prompt: 'Add perennial vegetables and food crops suitable for home gardens.' },
  { key: 'specialty-crops', label: 'Specialty crops', prompt: 'Add specialty, Asian, and regional garden crops not already in the catalog.' },
] as const
