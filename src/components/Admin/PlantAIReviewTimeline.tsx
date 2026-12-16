'use client'

import React from 'react'
import { useField } from '@payloadcms/ui'

type Review = {
  reviewNumber?: number | null
  reviewedAt?: string | null
  modelLabel?: string | null
  verdict?: string | null
  confidence?: string | null
  opinion?: string | null
  notesForNextReview?: string | null
  appliedFields?: string[] | null
  changesSummary?: string | null
}

export const PlantAIReviewTimeline: React.FC<{ path: string }> = ({ path }) => {
  const { value } = useField<Review[]>({ path })
  const reviews = Array.isArray(value) ? [...value].reverse() : []
  return <section aria-label="AI review history" style={{ margin: '1rem 0', padding: '1rem', border: '1px solid var(--theme-elevation-150)', borderRadius: 8 }}>
    <h3 style={{ marginTop: 0 }}>AI review history</h3>
    {!reviews.length ? <p>No AI reviews yet.</p> : <ol style={{ margin: 0, paddingLeft: '1.25rem' }}>
      {reviews.map((review, index) => <li key={`${review.reviewNumber ?? index}-${review.reviewedAt ?? index}`} style={{ padding: '0 0 1.25rem .5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem', alignItems: 'baseline' }}>
          <strong>Review #{review.reviewNumber ?? reviews.length - index}</strong>
          <span>{review.modelLabel || 'AI model'}</span>
          <span>{review.verdict || 'reviewed'} · {review.confidence || 'confidence unknown'}</span>
          {review.reviewedAt && <time dateTime={review.reviewedAt}>{new Date(review.reviewedAt).toLocaleString()}</time>}
        </div>
        {review.opinion && <p><strong>Opinion:</strong> {review.opinion}</p>}
        {review.notesForNextReview && <p style={{ padding: '.6rem', background: 'var(--theme-elevation-50)', borderRadius: 4 }}><strong>For the next review:</strong> {review.notesForNextReview}</p>}
        {review.changesSummary && <p><strong>Changes:</strong> {review.changesSummary}</p>}
        {!!review.appliedFields?.length && <p><strong>Updated fields:</strong> {review.appliedFields.join(', ')}</p>}
      </li>)}
    </ol>}
  </section>
}

export default PlantAIReviewTimeline
