import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import './Button.css'

type Variant = 'primary' | 'secondary' | 'ghost' | 'sun'

type Common = { variant?: Variant; children: ReactNode; icon?: boolean }

type AnchorProps = Common & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }
type NativeButtonProps = Common & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined }

function Arrow() {
  return (
    <svg className="btn__icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Button(props: AnchorProps | NativeButtonProps) {
  const { variant = 'primary', children, icon = false, className = '', ...rest } = props
  const cls = `btn btn--${variant} ${className}`.trim()
  const content = (
    <>
      <span>{children}</span>
      {icon && <Arrow />}
    </>
  )
  if ('href' in rest && rest.href !== undefined) {
    return (
      <a className={cls} {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {content}
      </a>
    )
  }
  return (
    <button className={cls} type="button" {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}>
      {content}
    </button>
  )
}
