import React from "react";

export function Card({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`qrew-ui-card ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`qrew-ui-card-header ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={`qrew-ui-card-title ${className}`.trim()} {...rest}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`qrew-ui-card-desc ${className}`.trim()} {...rest}>
      {children}
    </p>
  );
}

export function CardContent({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`qrew-ui-card-content ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`qrew-ui-card-footer ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
