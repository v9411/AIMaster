"use client";

interface PreviewItem {
  id: string;
  name: string;
  sizeLabel: string;
  previewUrl: string;
}

interface PreviewGridProps {
  items: PreviewItem[];
  onRemove: (id: string) => void;
}

export function PreviewGrid({ items, onRemove }: PreviewGridProps) {
  if (items.length === 0) {
    return (
      <div className="message">
        <p className="panel-subtitle">선택된 이미지가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="register-preview-grid">
      {items.map((item) => (
        <article key={item.id} className="register-preview-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.previewUrl} alt={item.name} />
          <div className="register-preview-card__body">
            <div className="register-preview-card__meta">
              <strong className="register-preview-card__title">{item.name}</strong>
              <span>{item.sizeLabel}</span>
            </div>
            <button
              type="button"
              className="button secondary"
              onClick={() => onRemove(item.id)}
            >
              삭제
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
