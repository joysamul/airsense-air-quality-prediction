const buttonStyles = {
  primary: 'bg-forest text-white hover:bg-forest-dark',
  subtle: 'border border-line bg-white text-ink hover:bg-wash',
  ghost: 'text-muted hover:bg-wash hover:text-ink',
  danger: 'bg-danger-soft text-danger hover:bg-danger/15',
}

export function Button({ variant = 'primary', icon: Icon, children, className = '', ...props }) {
  return (
    <button className={`ui-button ${buttonStyles[variant]} ${className}`} {...props}>
      {Icon && <Icon aria-hidden="true" size={16} strokeWidth={1.8} />}
      {children}
    </button>
  )
}

export function Panel({ className = '', children, ...props }) {
  return <section className={`panel ${className}`} {...props}>{children}</section>
}

export function Eyebrow({ children, className = '' }) {
  return <p className={`eyebrow ${className}`}>{children}</p>
}

export function StatusTag({ tone = 'neutral', children }) {
  return <span className={`status-tag status-${tone}`}>{children}</span>
}
