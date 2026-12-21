import { useState, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';

interface SpotlightCardProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  spotColor?: string;
  innerClassName?: string;
}

export function SpotlightCard({
  children,
  className = '',
  innerClassName = '',
  spotColor = 'rgba(15, 17, 22, 0.04)',
  ...rest
}: SpotlightCardProps) {
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });

  return (
    <motion.div
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setSpot({
          x: ((e.clientX - r.left) / Math.max(r.width, 1)) * 100,
          y: ((e.clientY - r.top) / Math.max(r.height, 1)) * 100,
          active: true
        });
      }}
      onPointerLeave={() => setSpot((s) => ({ ...s, active: false }))}
      className={`relative overflow-hidden ${className}`}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0,
          background: `radial-gradient(380px circle at ${spot.x}% ${spot.y}%, ${spotColor}, transparent 68%)`
        }}
      />
      <div className={`relative z-10 h-full ${innerClassName}`}>{children}</div>
    </motion.div>
  );
}
