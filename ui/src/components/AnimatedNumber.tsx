import { useEffect, useState } from 'react';
import { useSpring } from 'framer-motion';

interface AnimatedNumberProps {
  value: number | undefined;
  lang: string;
  className?: string;
}

export function AnimatedNumber({ value, lang, className = '' }: AnimatedNumberProps) {
  const spring = useSpring(value ?? 0, { stiffness: 120, damping: 20, mass: 0.6 });
  const [display, setDisplay] = useState(value ?? 0);

  useEffect(() => {
    if (value !== undefined) {
      spring.set(value);
    }
  }, [value, spring]);

  useEffect(() => {
    return spring.on('change', (latest) => setDisplay(Math.round(latest)));
  }, [spring]);

  if (value === undefined || value === null) {
    return <span className={className}>--</span>;
  }

  return <span className={className}>{display.toLocaleString(lang)}</span>;
}
