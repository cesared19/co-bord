import { elementBounds, type ElementMap, toScreen } from './geometry'
import { dayLabel, isDueToday, isOverdue, KIND_LABEL, STATUS, type Topic } from './topics'
import type { Camera } from './types'

/**
 * Above each card that stands for a daily topic or agreement: its status, owner and due date, red when overdue.
 * A click opens it in the Daily panel.
 */
export function TopicBadges({
	elements,
	topics,
	camera,
	onOpen,
}: {
	elements: ElementMap
	topics: Map<number, Topic>
	camera: Camera
	onOpen: (topicId: number) => void
}) {
	return (
		<>
			{[...elements.values()].map((el) => {
				if (el.type === 'connector' || !el.topic) return null
				const t = topics.get(el.topic)
				if (!t) return null
				const b = elementBounds(el, elements)
				const p = toScreen(camera, { x: b.x, y: b.y })
				const overdue = isOverdue(t)
				const color = overdue ? '#dc2626' : STATUS[t.status].color
				const due =
					t.dueDate && t.status !== 'done'
						? `${overdue ? 'Overdue ' : isDueToday(t) ? 'Today ' : ''}${dayLabel(t.dueDate, { month: 'short', day: 'numeric' })}`
						: null
				return (
					<button
						key={el.id}
						type="button"
						data-ui
						title={`${KIND_LABEL[t.kind]}: ${t.title} (${STATUS[t.status].label})`}
						onPointerDown={(e) => e.stopPropagation()}
						onClick={() => onOpen(t.id)}
						className="pointer-events-auto absolute flex h-5 max-w-60 -translate-y-[calc(100%+4px)] items-center gap-1 rounded-full border bg-white px-1.5 text-[11px] font-semibold whitespace-nowrap text-gray-800 shadow-sm dark:bg-gray-900 dark:text-gray-100"
						style={{ left: p.x, top: p.y, borderColor: color }}
					>
						<span className="size-2 shrink-0 rounded-full" style={{ background: STATUS[t.status].color }} aria-hidden />
						<span>{t.status === 'done' ? 'Done' : KIND_LABEL[t.kind]}</span>
						{t.ownerName && <span className="truncate font-normal text-gray-600 dark:text-gray-300">{t.ownerName}</span>}
						{due && (
							<span className={overdue ? 'text-red-600 dark:text-red-400' : 'font-normal text-gray-600 dark:text-gray-300'}>{due}</span>
						)}
					</button>
				)
			})}
		</>
	)
}
