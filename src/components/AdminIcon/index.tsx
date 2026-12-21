import React from 'react'

import { BindexMark } from '@/components/BindexMark'

type AdminIconProps = { className?: string }

const AdminIcon: React.FC<AdminIconProps> = ({ className }) => (
  <BindexMark className={['graphic-icon', 'bindex-admin-icon', className].filter(Boolean).join(' ')} />
)

export default AdminIcon
