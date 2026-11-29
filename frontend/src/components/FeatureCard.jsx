function FeatureCard({
  icon: Icon,
  title,
  description,
  highlight,
  accentColor = '#1685D4',
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all duration-300 hover:border-slate-300 hover:shadow-md">
      {/* Top accent indicator strip */}
      <div
        className="absolute top-0 left-0 h-1.5 w-full"
        style={{ backgroundColor: accentColor }}
      />

      <div className="flex items-start gap-4">
        {Icon && (
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${accentColor}15` }}
          >
            <Icon className="h-5 w-5" style={{ color: accentColor }} />
          </div>
        )}

        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-base font-bold text-[#123B70]">{title}</h4>
          </div>

          {highlight && (
            <span
              className="mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase"
              style={{
                backgroundColor: `${accentColor}12`,
                color: accentColor,
              }}
            >
              {highlight}
            </span>
          )}

          <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
            {description}
          </p>
        </div>
      </div>
    </div>
  )
}

export default FeatureCard
