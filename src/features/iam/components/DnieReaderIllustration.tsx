import React from 'react';

interface DnieReaderIllustrationProps {
  isScanning?: boolean;
  isCardPresent?: boolean;
}

/**
 * Ilustración vectorial de la lectora inteligente DNIe 3.0 con anillo punteado concéntrico.
 * Diseñada a medida para coincidir exactamente con el ícono central de mockups/login.png.
 */
export const DnieReaderIllustration: React.FC<DnieReaderIllustrationProps> = ({
  isScanning = true,
  isCardPresent = false,
}) => {
  return (
    <div className="relative w-[74px] h-[74px] flex items-center justify-center">
      {/* Anillo exterior punteado */}
      <div
        className={`absolute inset-0 rounded-full border border-dashed border-[#cbd5e1] ${
          isScanning ? 'animate-[spin_18s_linear_infinite]' : ''
        }`}
      />

      {/* Círculo interior celeste suave */}
      <div className="w-[62px] h-[62px] rounded-full bg-[#edf4ff] flex items-center justify-center relative">
        <svg
          width="36"
          height="36"
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Lectora de tarjetas DNIe 3.0"
        >
          {/* Puntos indicadores superiores (destellos ámbar/naranja del chip) */}
          <circle cx="17" cy="9.5" r="1.2" fill="#d97706" />
          <circle cx="20" cy="8.5" r="1.2" fill="#f59e0b" />
          <circle cx="23" cy="9.5" r="1.2" fill="#d97706" />
          <circle cx="18.5" cy="11.5" r="1.1" fill="#f59e0b" />
          <circle cx="21.5" cy="11.5" r="1.1" fill="#f59e0b" />

          {/* Tarjeta inteligente azul con chip dorado asomando en la ranura */}
          <rect
            x="13"
            y="13"
            width="14"
            height="8"
            rx="1.5"
            fill={isCardPresent ? '#10b981' : '#3b82f6'}
          />
          <rect x="17.5" y="14.2" width="5" height="3.6" rx="0.8" fill="#fbbf24" />

          {/* Cuerpo de la lectora inteligente (gris carbón oscuro) */}
          <rect x="8.5" y="17.5" width="23" height="14" rx="2.5" fill="#1e293b" />

          {/* Ranura superior de inserción */}
          <rect x="11" y="17.5" width="18" height="2" rx="0.8" fill="#0f172a" />

          {/* Indicador luminoso frontal de la lectora */}
          <rect
            x="17.5"
            y="24"
            width="5"
            height="2"
            rx="1"
            fill={isCardPresent ? '#34d399' : '#f59e0b'}
          />
        </svg>
      </div>
    </div>
  );
};

