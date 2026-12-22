import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RotateCw } from 'lucide-react'
import { getCaptchaImage } from '@/admin/api/client'
import { cn } from '@/lib/utils'

interface ClickPoint {
  /** 相对原图坐标 */
  x: number
  y: number
  t: number
}

interface ClickCaptchaProps {
  /** 每次外部状态变化（如登录失败）时 +1 触发刷新 */
  refreshSignal?: number
  /** 完成点选后回传 captchaId + 轨迹 JSON；重置/未点满时回传 null */
  onChange: (result: { captchaId: string; trackJson: string } | null) => void
  /** 需要点击的文字个数（后端 WORD_IMAGE_CLICK 实测为 4） */
  clickCount?: number
  className?: string
}

/**
 * tianai 文字点选验证码：顶部展示提示图（按顺序绘制的待点文字），
 * 用户在下方背景图中依次点击对应文字，点满后组装 ImageCaptchaTrack
 * 轨迹 JSON 交给父级随登录提交。
 */
export function ClickCaptcha({
  refreshSignal = 0,
  onChange,
  clickCount = 4,
  className,
}: ClickCaptchaProps) {
  /** 已点记录与所属验证码绑定：验证码变化后自动视为空 */
  const [clicked, setClicked] = useState<{
    captchaId: string
    points: ClickPoint[]
  }>({
    captchaId: '',
    points: [],
  })
  const startTimeRef = useRef(0)
  const imgWrapRef = useRef<HTMLDivElement>(null)
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const { data, refetch, isFetching } = useQuery({
    queryKey: ['captcha'],
    queryFn: getCaptchaImage,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
  })

  const captchaId = data?.captchaId ?? ''
  const points = clicked.captchaId === captchaId ? clicked.points : []

  // 验证码刷新后通知父级清空已选轨迹
  useEffect(() => {
    if (captchaId) onChangeRef.current(null)
  }, [captchaId])

  // 外部信号触发刷新
  useEffect(() => {
    if (refreshSignal > 0) void refetch()
  }, [refreshSignal, refetch])

  const bgWidth = data?.backgroundImageWidth || 0
  const bgHeight = data?.backgroundImageHeight || 0

  const imageSrc = useMemo(() => {
    const raw = data?.backgroundImage
    if (!raw) return ''
    return raw.startsWith('data:') ? raw : `data:image/jpeg;base64,${raw}`
  }, [data])

  /** 提示图：待点文字及其点击顺序 */
  const tipSrc = useMemo(() => {
    const raw = data?.templateImage
    if (!raw) return ''
    return raw.startsWith('data:') ? raw : `data:image/jpeg;base64,${raw}`
  }, [data])

  const handleImgClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!data || points.length >= clickCount) return
    const rect = imgWrapRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return
    const width = data.backgroundImageWidth || rect.width
    const height = data.backgroundImageHeight || rect.height
    const point: ClickPoint = {
      x: ((e.clientX - rect.left) / rect.width) * width,
      y: ((e.clientY - rect.top) / rect.height) * height,
      t: Date.now(),
    }
    if (points.length === 0) startTimeRef.current = point.t
    const next = [...points, point]
    setClicked({ captchaId: data.captchaId, points: next })

    if (next.length >= clickCount) {
      // tianai ImageCaptchaTrack 轨迹结构
      const track = {
        bgImageWidth: data.backgroundImageWidth,
        bgImageHeight: data.backgroundImageHeight,
        startTime: startTimeRef.current,
        stopTime: point.t,
        trackList: next.map((p) => ({
          x: p.x,
          y: p.y,
          t: p.t - startTimeRef.current,
          type: 'CLICK',
        })),
      }
      onChangeRef.current({
        captchaId: data.captchaId,
        trackJson: JSON.stringify(track),
      })
    } else {
      onChangeRef.current(null)
    }
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-col gap-2 rounded-[14px] border border-[#E8E2D9] bg-[#FBF9F5] p-3">
        {tipSrc && (
          <div className="flex h-[30px] items-center gap-1.5">
            <span className="shrink-0 text-xs leading-none text-[#8C8378]">请依次点击：</span>
            <img
              src={tipSrc}
              alt="待点击文字提示"
              draggable={false}
              className="h-[30px] w-auto max-w-[220px] object-contain mix-blend-multiply select-none"
            />
          </div>
        )}
        <div
          ref={imgWrapRef}
          onClick={handleImgClick}
          data-testid="captcha-canvas"
          data-captcha-id={data?.captchaId}
          className="relative w-full cursor-crosshair overflow-hidden rounded-[10px] bg-[#F1EDE7] select-none"
          style={
            bgWidth > 0 && bgHeight > 0
              ? { aspectRatio: `${bgWidth} / ${bgHeight}` }
              : { height: 150 }
          }
        >
          {imageSrc && (
            <img
              src={imageSrc}
              alt="验证码"
              draggable={false}
              className="pointer-events-none h-full w-full object-contain"
            />
          )}
          {isFetching && !imageSrc && (
            <div className="flex h-full items-center justify-center text-sm text-[#8C8378]">
              验证码加载中...
            </div>
          )}
          {points.map((p, i) => (
            <span
              key={`${p.x}-${p.y}-${i}`}
              className="absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#2A2724] text-xs font-semibold text-white"
              style={{
                left: `${bgWidth > 0 ? (p.x / bgWidth) * 100 : 0}%`,
                top: `${bgHeight > 0 ? (p.y / bgHeight) * 100 : 0}%`,
              }}
            >
              {i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between text-[11px] leading-none text-[#8C8378]">
        <span>
          {points.length >= clickCount
            ? '已完成验证'
            : tipSrc
              ? `请按上方提示依次点击（${points.length}/${clickCount}）`
              : `请依次点击图中文字（${points.length}/${clickCount}）`}
        </span>
        <button
          type="button"
          className="flex h-5 items-center gap-1 bg-transparent p-0 text-xs font-medium text-[#5A534B] transition-colors hover:text-[#2A2724] focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RotateCw className={cn('size-3.5', isFetching && 'animate-spin')} />
          刷新
        </button>
      </div>
    </div>
  )
}
