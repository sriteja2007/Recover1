import { Link } from 'react-router-dom';
import { Bookmark, Calendar, MapPin, Tag } from 'lucide-react';
import type { ItemReport } from '@/domain/models';
import { Card, cn } from '@/components/ui/primitives';
import { ItemStatusBadge, KindBadge } from './ItemStatusBadge';

export function ItemCard({
  item,
  isSaved = false,
  onToggleSave,
}: {
  item: ItemReport;
  isSaved?: boolean;
  onToggleSave?: (itemId: string) => void;
}) {
  return (
    <Card className="group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative h-40 w-full overflow-hidden bg-[#F3EFE6] dark:bg-[#0D1A2E]">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            loading="lazy"
          />
        ) : null}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <KindBadge kind={item.kind} />
          <ItemStatusBadge status={item.status} />
        </div>
        {onToggleSave ? (
          <button
            type="button"
            onClick={() => onToggleSave(item.id)}
            aria-label={isSaved ? `Remove ${item.title} from saved items` : `Save ${item.title}`}
            aria-pressed={isSaved}
            className={cn(
              'absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-xs transition-colors cursor-pointer',
              isSaved
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-white/70 bg-white/85 text-[#0F1E36] hover:bg-white dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100',
            )}
          >
            <Bookmark className={cn('h-4 w-4', isSaved && 'fill-current')} />
          </button>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            {item.category}
          </span>
          <span>
            {item.brand} • {item.color}
          </span>
        </div>

        <Link
          to={`/items/${item.id}`}
          className="mt-2 line-clamp-2 text-base font-bold text-[#0F1E36] hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400"
        >
          {item.title}
        </Link>

        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {item.description}
        </p>

        <div className="mt-auto space-y-1.5 pt-4 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span className="truncate">
              {item.campusZone} · {item.areaHint}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              {item.eventDate}
            </span>
            <Link
              to={`/items/${item.id}`}
              className="font-semibold text-[#0F1E36] underline-offset-4 hover:underline dark:text-emerald-400"
            >
              Inspect &rarr;
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
