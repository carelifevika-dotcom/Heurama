import { BookOpen, Code2, HeartPulse, LineChart } from 'lucide-react';
import { useState } from 'react';
import heroAcademyImg from '../assets/images/heurama_hero_academy_1798363109245.jpg';
import trackBusinessImg from '../assets/images/heurama_track_business_1798363110040.jpg';
import trackCsImg from '../assets/images/heurama_track_cs_1798363109766.jpg';
import trackHealthcareImg from '../assets/images/heurama_track_healthcare_1798363109677.jpg';
import type { ProgramTrack } from '../types';

export const HERO_CAMPUS_MEDIA = {
  src: heroAcademyImg,
  alt: 'Minimalist modern academy reading room at dusk with warm directional architectural light',
};

export const TRACK_MEDIA: Record<
  ProgramTrack,
  {
    src: string;
    alt: string;
    label: string;
    fallbackGradient: string;
    icon: typeof HeartPulse;
  }
> = {
  healthcare: {
    src: trackHealthcareImg,
    alt: 'Minimalist clinical stethoscope and anatomical study notebook on dark slate stone',
    label: 'Healthcare',
    fallbackGradient: 'from-[#111214] via-[#1C1E23] to-[#2B2D33]',
    icon: HeartPulse,
  },
  business: {
    src: trackBusinessImg,
    alt: 'Architectural boardroom table in smoked dark oak with cream linen notebook and fountain pen',
    label: 'Business',
    fallbackGradient: 'from-[#151412] via-[#24211B] to-[#3A3224]',
    icon: LineChart,
  },
  'computer-science': {
    src: trackCsImg,
    alt: 'Minimalist software engineering workstation illuminated by a warm brass task lamp',
    label: 'Computer Science',
    fallbackGradient: 'from-[#0D0E10] via-[#17191E] to-[#262930]',
    icon: Code2,
  },
};

export function EditorialImage({
  src,
  alt,
  fallbackTitle,
  track,
  className = '',
  imgClassName = 'h-full w-full object-cover',
}: {
  src: string;
  alt: string;
  fallbackTitle: string;
  track?: ProgramTrack;
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const trackInfo = track ? TRACK_MEDIA[track] : null;
  const Icon = trackInfo?.icon || BookOpen;
  const gradient = trackInfo?.fallbackGradient || 'from-[#0D0E10] via-[#17191E] to-[#262930]';

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${gradient} p-6 text-center text-[#F4F3EF] ${className}`}
      >
        <Icon className="h-8 w-8 text-[#D4B483]" aria-hidden="true" />
        <p className="mt-2 font-display text-sm font-medium">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#141518] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    </div>
  );
}
