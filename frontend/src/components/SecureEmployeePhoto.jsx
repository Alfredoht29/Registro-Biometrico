import React, { useEffect, useState } from 'react';
import { api } from '../services/api';

export default function SecureEmployeePhoto({
  employeeId,
  alt,
  className,
}) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = null;
    let active = true;

    setSrc(null);

    api.getEmployeePhoto(employeeId, controller.signal)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [employeeId]);

  if (!src) {
    return (
      <svg
        viewBox="0 0 120 120"
        className={className}
        role="img"
        aria-label={alt || 'Empleado'}
      >
        <rect width="120" height="120" fill="#f1f5f9" />
        <circle cx="60" cy="45" r="18" fill="#94a3b8" />
        <path
          d="M25 100 Q25 65 60 65 Q95 65 95 100"
          fill="#94a3b8"
        />
      </svg>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setSrc(null)}
    />
  );
}
