import { ShieldCheck } from 'lucide-react';

export function ProductPreview({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="product-preview product-story" aria-label="CitiSphere product workflow">
      <div className="preview-canvas">
        <header>
          <div>
            <small>One governed workforce record</small>
            <b>From daily HR work to human decisions</b>
          </div>
          <span>
            <ShieldCheck size={15} /> Scope-aware by design
          </span>
        </header>
        <section className="preview-activity">
          {[
            ['Manage', 'Employee records and operational workflows'],
            ['Understand', 'Real workforce metrics and explainable evidence'],
            ['Plan', 'Scenarios, workforce plans and controlled recruitment demand'],
          ].map(([title, description], index) => (
            <span key={title}>
              <i className={['blue', 'green', 'orange'][index]} />
              <b>{title}</b>
              <small>{description}</small>
            </span>
          ))}
        </section>
        <section className="preview-insight">
          <div>
            <small>Designed for accountable decisions</small>
            <b>Evidence stays attached to the workflow</b>
            <p>CitiSphere presents persisted records and scoped calculations without automated employment decisions.</p>
            <button type="button" onClick={onOpen}>
              Sign in to your workspace →
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
