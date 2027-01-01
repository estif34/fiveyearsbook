import React from 'react';
import { Link } from 'react-router-dom';
import { docsTarget, homeTarget, type NavTarget } from '../lib/urls';
import { useAppTarget } from '../context/AppBaseContext';

export function SmartLink({
  target,
  children,
  className,
  style,
  title,
  onClick,
}: {
  target: NavTarget;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  onClick?: (e: React.MouseEvent) => void;
}) {
  if (target.external) {
    return (
      <a href={target.href} className={className} style={style} title={title} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <Link to={target.href} className={className} style={style} title={title} onClick={onClick}>
      {children}
    </Link>
  );
}

/** Navigate within the Five-Year Log app given a subpath like '/calendar' or '?date=2026-01-01'. */
export function AppLink({
  to = '',
  children,
  className,
  style,
  title,
  onClick,
}: {
  to?: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const target = useAppTarget(to);
  return (
    <SmartLink target={target} className={className} style={style} title={title} onClick={onClick}>
      {children}
    </SmartLink>
  );
}

export function DocsLink({ to = '', children, className, style, onClick }: { to?: string; children: React.ReactNode; className?: string; style?: React.CSSProperties; onClick?: () => void }) {
  return (
    <SmartLink target={docsTarget(to)} className={className} style={style} onClick={onClick}>
      {children}
    </SmartLink>
  );
}

export function HomeLink({ children, className, style, onClick }: { children: React.ReactNode; className?: string; style?: React.CSSProperties; onClick?: () => void }) {
  return (
    <SmartLink target={homeTarget()} className={className} style={style} onClick={onClick}>
      {children}
    </SmartLink>
  );
}
