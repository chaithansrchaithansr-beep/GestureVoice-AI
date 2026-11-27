import React from "react";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
  children: React.ReactNode;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  hoverable = false,
  className = "",
  children,
  ...rest
}) => {
  return (
    <div
      className={`glass-panel rounded-2xl p-5 ${hoverable ? "glass-panel-hover" : ""} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};
