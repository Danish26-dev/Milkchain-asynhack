import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { fadeUp, inView, stagger } from '../lib/motion'
import './SectionHeader.css'

type Props = {
  eyebrow: string
  title: string
  id?: string
  children?: ReactNode
  align?: 'left' | 'center'
  aside?: ReactNode
}

export function SectionHeader({ eyebrow, title, id, children, align = 'left', aside }: Props) {
  return (
    <motion.header className={`section-header section-header--${align}`} variants={stagger(0.08)} {...inView}>
      <div className="section-header__main">
        <motion.p className="section-header__eyebrow" variants={fadeUp}>
          <span aria-hidden="true" className="section-header__tick" />
          {eyebrow}
        </motion.p>
        <motion.h2 id={id} className="section-header__title" variants={fadeUp}>
          {title}
        </motion.h2>
      </div>
      {(children || aside) && (
        <motion.div className="section-header__body" variants={fadeUp}>
          {children}
          {aside}
        </motion.div>
      )}
    </motion.header>
  )
}
