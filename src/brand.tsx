type BrandVariant = 'adaptive' | 'light' | 'dark';

type BrandImageProps = {
  className?: string;
  variant?: BrandVariant;
};

export function BrandLogo({
  className = '',
  variant = 'adaptive',
}: BrandImageProps) {
  if (variant === 'adaptive') {
    return (
      <span className={`brand-logo-adaptive ${className}`}>
        <img
          alt="RijFiks"
          className="brand-logo-light"
          height="60"
          src="/logo.svg"
          width="180"
        />
        <img
          alt="RijFiks"
          className="brand-logo-dark"
          height="60"
          src="/logo-dark.svg"
          width="180"
        />
      </span>
    );
  }

  return (
    <img
      alt="RijFiks"
      className={className}
      height="60"
      src={variant === 'dark' ? '/logo-dark.svg' : '/logo.svg'}
      width="180"
    />
  );
}

export function BrandIcon({
  className = '',
  variant = 'light',
}: BrandImageProps) {
  return (
    <img
      alt=""
      aria-hidden="true"
      className={className}
      height="40"
      src={
        variant === 'dark' ? '/brand-icon-dark.svg' : '/brand-icon.svg'
      }
      width="40"
    />
  );
}
