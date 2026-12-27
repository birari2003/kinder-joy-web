import React from 'react';

interface PageBannerProps {
  title: string;
  subtitle: string;
  imageSrc: string;
  heightClass?: string;
  actions?: React.ReactNode;
}

export function PageBanner({
  title,
  subtitle,
  imageSrc,
  heightClass = 'min-h-[124px]',
  actions,
}: PageBannerProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-[16px] border border-[#EFE2D8] bg-gradient-to-r from-[#FFF0E4] via-[#FCE8DA] to-[#F7DEC9] shadow-[0_3px_12px_-4px_rgba(79,8,20,0.08)] ${heightClass} flex items-center`}
    >
      {/* Right-aligned reference artwork seamlessly faded into warm cream */}
      <div className="hidden md:block absolute inset-y-0 right-0 w-[62%] pointer-events-none">
        <img
          src={imageSrc}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, #FCE8DA 0%, rgba(252,232,218,0.82) 18%, rgba(252,232,218,0.18) 42%, rgba(252,232,218,0) 68%)',
          }}
        />
      </div>

      <div className="relative z-10 px-6 py-5 max-w-[640px]">
        <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#650B1B] leading-[1.18] text-balance">
          {title}
        </h2>
        <p className="text-[13px] sm:text-[14px] text-[#374151] mt-1.5 font-normal">
          {subtitle}
        </p>
        <div className="h-[3px] w-16 rounded-full bg-[#8F1025] mt-2.5" />
        {actions && <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
