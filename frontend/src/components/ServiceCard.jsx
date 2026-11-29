import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

function ServiceCard({
  icon: Icon,
  title,
  description,
  badge = 'Active',
  color = 'blue',
  to = '/dashboard',
  linkText = 'Explore Service',
}) {
  const colorStyles = {
    navy: {
      badgeBg: 'bg-[#123B70]/10',
      badgeText: 'text-[#123B70]',
      iconBg: 'bg-[#123B70]/10',
      iconText: 'text-[#123B70]',
      hoverBorder: 'hover:border-[#123B70]/40',
    },
    blue: {
      badgeBg: 'bg-[#1685D4]/10',
      badgeText: 'text-[#1685D4]',
      iconBg: 'bg-[#1685D4]/10',
      iconText: 'text-[#1685D4]',
      hoverBorder: 'hover:border-[#1685D4]/40',
    },
    teal: {
      badgeBg: 'bg-[#13B8A6]/10',
      badgeText: 'text-[#13B8A6]',
      iconBg: 'bg-[#13B8A6]/10',
      iconText: 'text-[#13B8A6]',
      hoverBorder: 'hover:border-[#13B8A6]/40',
    },
  }

  const activeTheme = colorStyles[color] || colorStyles.blue

  return (
    <div
      className={`group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${activeTheme.hoverBorder}`}
    >
      <div>
        <div className="flex items-center justify-between">
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105 ${activeTheme.iconBg}`}
          >
            {Icon && <Icon className={`h-6 w-6 ${activeTheme.iconText}`} />}
          </div>
          {badge && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${activeTheme.badgeBg} ${activeTheme.badgeText}`}
            >
              {badge}
            </span>
          )}
        </div>

        <h3 className="mt-5 text-lg font-bold text-[#123B70] group-hover:text-[#1685D4] transition-colors">
          {title}
        </h3>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {description}
        </p>
      </div>

      <div className="mt-6 pt-4 border-t border-slate-100">
        <Link
          to={to}
          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${activeTheme.iconText} transition-all hover:gap-2`}
        >
          <span>{linkText}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  )
}

export default ServiceCard
