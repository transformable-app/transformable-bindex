import React from 'react'

import { BindexMark } from '@/components/BindexMark'

const AdminLogo: React.FC = () => (
  <span className="graphic-logo inline-flex items-center gap-2">
    <BindexMark className="h-8 w-8 text-[#173f30]" />
    <span className="text-lg font-bold tracking-tight" style={{ fontFamily: 'Georgia, serif' }}>
      Bindex
    </span>
  </span>
)

export default AdminLogo
