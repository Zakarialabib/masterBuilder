import { useState, useRef, useEffect, useCallback } from "react";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Type,
  Image,
  Square,
  Heading,
  GripVertical,
  Trash2,
  LayoutTemplate,
  Download,
  Upload,
  Sparkles,
  Minus,
  MoveVertical,
  SquareStack,
  Video,
  Columns3,
  BarChart3,
  RotateCcw,
  CopyPlus,
  Undo2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { downloadBundle, importBundle, type AssetBundle } from "@/lib/assets";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { notify } from "@/stores/notifications";

type BlockType =
  | "heading"
  | "text"
  | "image"
  | "button"
  | "divider"
  | "spacer"
  | "card"
  | "video"
  | "columns"
  | "stat";

interface Block {
  id: string;
  type: BlockType;
  props: Record<string, string>;
}

/** Default props for each block type — used by addBlock, reset, and duplicate. */
const DEFAULT_PROPS: Record<BlockType, Record<string, string>> = {
  heading: { text: "Heading" },
  text: { text: "Some text" },
  image: { src: "https://picsum.photos/800/400" },
  button: { text: "Click me" },
  divider: { style: "solid" },
  spacer: { height: "40" },
  card: { title: "Card title", body: "Card body text" },
  video: { src: "", poster: "" },
  columns: { count: "2" },
  stat: { label: "Label", value: "0" },
};

const palette: { type: BlockType; label: string; icon: typeof Type }[] = [
  { type: "heading", label: "Heading", icon: Heading },
  { type: "text", label: "Text", icon: Type },
  { type: "image", label: "Image", icon: Image },
  { type: "button", label: "Button", icon: Square },
  { type: "divider", label: "Divider", icon: Minus },
  { type: "spacer", label: "Spacer", icon: MoveVertical },
  { type: "card", label: "Card", icon: SquareStack },
  { type: "video", label: "Video", icon: Video },
  { type: "columns", label: "Columns", icon: Columns3 },
  { type: "stat", label: "Stat", icon: BarChart3 },
];

const mkBlock = (
  id: string,
  type: BlockType,
  props: Record<string, string>
): Block => ({ id, type, props });

const templates: { name: string; blocks: Block[] }[] = [
  {
    name: "Landing",
    blocks: [
      mkBlock("t1", "heading", { text: "Welcome" }),
      mkBlock("t2", "text", { text: "A portable block-built page." }),
      mkBlock("t3", "button", { text: "Get started" }),
    ],
  },
  {
    name: "Hero + Image",
    blocks: [
      mkBlock("t1", "heading", { text: "Hero" }),
      mkBlock("t2", "image", { src: "https://picsum.photos/1920/1080" }),
    ],
  },
  {
    name: "Dashboard",
    blocks: [
      mkBlock("s1", "stat", { label: "Active users", value: "1,204" }),
      mkBlock("s2", "stat", { label: "Revenue", value: "$12.4k" }),
      mkBlock("s3", "stat", { label: "Open tickets", value: "37" }),
      mkBlock("c1", "card", {
        title: "Overview",
        body: "All systems nominal. No incidents in the last 24h.",
      }),
    ],
  },
  {
    name: "Contact Card",
    blocks: [
      mkBlock("c1", "card", {
        title: "Get in touch",
        body: "Reach the team at hello@example.com for anything.",
      }),
      mkBlock("b1", "button", { text: "Email us" }),
    ],
  },
];

let counter = 100;
const nextId = () => `b${counter++}`;

type EditorMode = "edit" | "preview";
const MAX_HISTORY = 50;

export function BlockEditor() {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [history, setHistory] = useState<Block[][]>([]);
  const [mode, setMode] = useState<EditorMode>("edit");
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor));
  const fileRef = useRef<HTMLInputElement>(null);

  /** Push the current canvas state onto the undo stack (capped at MAX_HISTORY). */
  const pushHistory = useCallback(() => {
    setHistory((h) => [...h.slice(-(MAX_HISTORY - 1)), blocks]);
  }, [blocks]);

  const addBlock = (type: BlockType) => {
    pushHistory();
    setBlocks((p) => [
      ...p,
      { id: nextId(), type, props: { ...DEFAULT_PROPS[type] } },
    ]);
  };

  const loadTemplate = (t: { blocks: Block[] }) => {
    pushHistory();
    setBlocks(
      t.blocks.map(
        (b): Block => ({ id: nextId(), type: b.type, props: { ...b.props } })
      )
    );
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    pushHistory();
    setBlocks((p) => {
      const from = p.findIndex((b) => b.id === active.id);
      const to = p.findIndex((b) => b.id === over.id);
      return arrayMove(p, from, to);
    });
  };

  const updateProp = (id: string, key: string, value: string) =>
    setBlocks((p) =>
      p.map((b) => (b.id === id ? { ...b, props: { ...b.props, [key]: value } } : b))
    );

  const remove = (id: string) => {
    pushHistory();
    setBlocks((p) => p.filter((b) => b.id !== id));
  };

  /** Revert a block's props to the defaults for its type. */
  const reset = (id: string) => {
    pushHistory();
    setBlocks((p) =>
      p.map((b) =>
        b.id === id ? { ...b, props: { ...DEFAULT_PROPS[b.type] } } : b
      )
    );
    notify.info("Block reset", "Reverted props to defaults.");
  };

  /** Clone a block with a fresh id, inserted right after the original. */
  const duplicate = (id: string) => {
    pushHistory();
    setBlocks((p) => {
      const idx = p.findIndex((b) => b.id === id);
      if (idx === -1) return p;
      const copy: Block = {
        id: nextId(),
        type: p[idx]!.type,
        props: { ...p[idx]!.props },
      };
      const next = [...p];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const resetAll = () => {
    pushHistory();
    setBlocks([]);
    setConfirmResetOpen(false);
    notify.success("Canvas cleared", "All blocks removed.");
  };

  const undo = useCallback(() => {
    if (history.length === 0) {
      notify.info("Nothing to undo");
      return;
    }
    const last = history[history.length - 1]!;
    setBlocks(last);
    setHistory((h) => h.slice(0, -1));
  }, [history]);

  // Keep a ref so the global Ctrl+Z listener always calls the latest undo.
  const undoRef = useRef(undo);
  useEffect(() => {
    undoRef.current = undo;
  }, [undo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onExport = () => {
    const bundle: AssetBundle = {
      format: 1,
      name: "page-export",
      templates: [
        {
          id: "page",
          name: "Page",
          tier: "free",
          blocks: blocks.map((b) => ({
            id: b.id,
            kind: b.type[0]!.toUpperCase() + b.type.slice(1),
            props: b.props,
            children: [],
          })),
        },
      ],
      meta: {},
    };
    downloadBundle(bundle, "master-page.json");
  };

  const onImportFile = async (file: File) => {
    try {
      const bundle = await importBundle(file);
      const tpl = bundle.templates[0];
      if (tpl) {
        pushHistory();
        setBlocks(
          tpl.blocks.map(
            (b): Block => ({
              id: b.id,
              type: (String(b.kind).toLowerCase() as BlockType),
              props: { ...b.props },
            })
          )
        );
      }
    } catch {
      /* toast already shown by importBundle */
    }
  };

  const onImportClick = () => fileRef.current?.click();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Block Editor"
        description="Drag-and-drop page builder. Blocks serialize to JSON — the same model Simple-Signage / smeMaster pages will use (see docs/DEVELOPER-GUIDE §Block-Editor)."
        icon={<LayoutTemplate className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{blocks.length}</span> blocks
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <SegmentedControl
              value={mode}
              onChange={(v) => setMode(v as EditorMode)}
              options={[
                { value: "edit", label: "Edit" },
                { value: "preview", label: "Preview" },
              ]}
            />
            <button
              onClick={undo}
              disabled={history.length === 0}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] hover:bg-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-40"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={14} /> Undo
            </button>
            <button
              onClick={() => setConfirmResetOpen(true)}
              disabled={blocks.length === 0}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] hover:bg-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-40"
              title="Reset all blocks"
            >
              <RotateCcw size={14} /> Reset All
            </button>
            <button
              onClick={onImportClick}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--ring)]"
            >
              <Upload size={14} /> Import
            </button>
            <button
              onClick={onExport}
              className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              <Download size={14} /> Export
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportFile(f);
                e.target.value = "";
              }}
            />
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* palette + templates */}
        <div className="space-y-3">
          <Card padding="md">
            <div className="mb-2 text-sm font-semibold text-[var(--text)]">Blocks</div>
            <div className="space-y-2">
              {palette.map((p) => (
                <button
                  key={p.type}
                  onClick={() => addBlock(p.type)}
                  className="flex w-full items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] hover:border-[var(--ring)]"
                >
                  <p.icon size={16} className="text-[var(--accent)]" /> {p.label}
                </button>
              ))}
            </div>
          </Card>
          <Card padding="md">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <LayoutTemplate size={16} className="text-[var(--accent)]" /> Templates
            </div>
            <div className="space-y-2">
              {templates.map((t) => (
                <button
                  key={t.name}
                  onClick={() => loadTemplate(t)}
                  className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-left text-sm text-[var(--text)] hover:border-[var(--ring)]"
                >
                  {t.name}
                </button>
              ))}
            </div>
          </Card>
        </div>

        {/* canvas */}
        <Card padding="md" className="lg:col-span-3">
          {blocks.length === 0 ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 py-12 text-center text-[var(--text-muted)]">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Sparkles className="h-6 w-6" />
              </div>
              <p className="text-sm">Drag blocks or pick a template to start building.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {templates.map((t) => (
                  <button
                    key={t.name}
                    onClick={() => loadTemplate(t)}
                    className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm hover:border-[var(--ring)]"
                  >
                    Load "{t.name}"
                  </button>
                ))}
              </div>
            </div>
          ) : mode === "preview" ? (
            <div className="space-y-4">
              {blocks.map((b) => (
                <div key={b.id}>{renderPreview(b)}</div>
              ))}
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {blocks.map((b) => (
                      <motion.div
                        key={b.id}
                        layout
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                      >
                        <SortableBlock
                          block={b}
                          onProp={updateProp}
                          onRemove={remove}
                          onReset={reset}
                          onDuplicate={duplicate}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </SortableContext>
            </DndContext>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset all blocks?"
        message="This will remove every block from the canvas. You can undo with Ctrl+Z afterwards."
        confirmLabel="Reset all"
        onConfirm={resetAll}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Edit-mode sortable block                                           */
/* ------------------------------------------------------------------ */

function SortableBlock({
  block,
  onProp,
  onRemove,
  onReset,
  onDuplicate,
}: {
  block: Block;
  onProp: (id: string, key: string, value: string) => void;
  onRemove: (id: string) => void;
  onReset: (id: string) => void;
  onDuplicate: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: block.id,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const actionBtn =
    "rounded p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text)]";

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-md border border-[var(--border)] bg-[var(--surface-2)]/40 p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs uppercase text-[var(--text-muted)]">
          <button {...attributes} {...listeners} className="cursor-grab">
            <GripVertical size={14} />
          </button>
          {block.type}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onReset(block.id)}
            className={actionBtn}
            title="Reset to defaults"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={() => onDuplicate(block.id)}
            className={actionBtn}
            title="Duplicate"
          >
            <CopyPlus size={14} />
          </button>
          <button
            onClick={() => onRemove(block.id)}
            className="rounded p-1 text-red-400 transition-colors hover:text-red-300"
            title="Remove"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {block.type === "heading" && (
          <input
            value={block.props.text ?? ""}
            onChange={(e) => onProp(block.id, "text", e.target.value)}
            className="w-full bg-transparent text-xl font-bold text-[var(--text)] outline-none"
            placeholder="Heading text"
          />
        )}
        {block.type === "text" && (
          <textarea
            value={block.props.text ?? ""}
            onChange={(e) => onProp(block.id, "text", e.target.value)}
            className="w-full bg-transparent text-[var(--text)] outline-none"
            rows={2}
            placeholder="Body text"
          />
        )}
        {block.type === "image" && (
          <div>
            <img src={block.props.src} alt="" className="mb-2 max-h-40 rounded" />
            <input
              value={block.props.src ?? ""}
              onChange={(e) => onProp(block.id, "src", e.target.value)}
              className="w-full rounded bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)] outline-none"
              placeholder="Image URL"
            />
          </div>
        )}
        {block.type === "button" && (
          <input
            value={block.props.text ?? ""}
            onChange={(e) => onProp(block.id, "text", e.target.value)}
            className="w-full rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white outline-none"
            placeholder="Button label"
          />
        )}
        {block.type === "divider" && (
          <div className="space-y-2">
            <hr
              className="border-0 border-t border-[var(--text-muted)]"
              style={{ borderStyle: (block.props.style ?? "solid") as "solid" | "dashed" }}
            />
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              Style
              <select
                value={block.props.style ?? "solid"}
                onChange={(e) => onProp(block.id, "style", e.target.value)}
                className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)] outline-none"
              >
                <option value="solid">solid</option>
                <option value="dashed">dashed</option>
              </select>
            </label>
          </div>
        )}
        {block.type === "spacer" && (
          <div className="space-y-2">
            <div style={{ height: `${Number(block.props.height ?? 40)}px` }} />
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              Height (px)
              <input
                type="number"
                min={0}
                value={block.props.height ?? 40}
                onChange={(e) => onProp(block.id, "height", e.target.value)}
                className="w-24 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)] outline-none"
              />
            </label>
          </div>
        )}
        {block.type === "card" && (
          <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
            <input
              value={block.props.title ?? ""}
              onChange={(e) => onProp(block.id, "title", e.target.value)}
              className="w-full bg-transparent text-base font-semibold text-[var(--text)] outline-none"
              placeholder="Card title"
            />
            <textarea
              value={block.props.body ?? ""}
              onChange={(e) => onProp(block.id, "body", e.target.value)}
              className="w-full bg-transparent text-sm text-[var(--text-muted)] outline-none"
              rows={2}
              placeholder="Card body"
            />
          </div>
        )}
        {block.type === "video" && (
          <div className="space-y-2">
            <input
              value={block.props.src ?? ""}
              onChange={(e) => onProp(block.id, "src", e.target.value)}
              className="w-full rounded bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)] outline-none"
              placeholder="Video URL (mp4…)"
            />
            <input
              value={block.props.poster ?? ""}
              onChange={(e) => onProp(block.id, "poster", e.target.value)}
              className="w-full rounded bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)] outline-none"
              placeholder="Poster image URL"
            />
          </div>
        )}
        {block.type === "columns" && (
          <div className="space-y-2">
            <div
              className="grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${Number(block.props.count ?? 2)}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: Number(block.props.count ?? 2) }).map((_, i) => (
                <div
                  key={i}
                  className="flex h-16 items-center justify-center rounded border border-dashed border-[var(--border)] text-xs text-[var(--text-muted)]"
                >
                  Column {i + 1}
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              Columns
              <select
                value={block.props.count ?? "2"}
                onChange={(e) => onProp(block.id, "count", e.target.value)}
                className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)] outline-none"
              >
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
            </label>
          </div>
        )}
        {block.type === "stat" && (
          <div className="flex items-end gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
            <div className="flex-1 space-y-1">
              <input
                value={block.props.label ?? ""}
                onChange={(e) => onProp(block.id, "label", e.target.value)}
                className="w-full bg-transparent text-xs uppercase text-[var(--text-muted)] outline-none"
                placeholder="Label"
              />
              <input
                value={block.props.value ?? ""}
                onChange={(e) => onProp(block.id, "value", e.target.value)}
                className="w-full bg-transparent text-2xl font-bold text-[var(--text)] outline-none"
                placeholder="Value"
              />
            </div>
            <BarChart3 size={20} className="text-[var(--accent)]" />
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Preview-mode rendering (end-user HTML, no inputs/handles)          */
/* ------------------------------------------------------------------ */

function renderPreview(block: Block) {
  switch (block.type) {
    case "heading":
      return (
        <h2 className="text-2xl font-bold text-[var(--text)]">
          {block.props.text || "Untitled"}
        </h2>
      );
    case "text":
      return (
        <p className="text-sm text-[var(--text-muted)]">
          {block.props.text || ""}
        </p>
      );
    case "image":
      return (
        <img
          src={block.props.src}
          alt={block.props.src ?? ""}
          className="max-h-72 w-full rounded-lg object-cover"
        />
      );
    case "button":
      return (
        <button className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white">
          {block.props.text || "Button"}
        </button>
      );
    case "divider":
      return (
        <hr
          className="border-0 border-t border-[var(--text-muted)]"
          style={{ borderStyle: (block.props.style ?? "solid") as "solid" | "dashed" }}
        />
      );
    case "spacer":
      return <div style={{ height: `${Number(block.props.height ?? 40)}px` }} />;
    case "card":
      return (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-4">
          <h3 className="text-base font-semibold text-[var(--text)]">
            {block.props.title || "Title"}
          </h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {block.props.body || ""}
          </p>
        </div>
      );
    case "video":
      return (
        <video
          src={block.props.src || undefined}
          poster={block.props.poster || undefined}
          controls
          className="w-full rounded-lg"
        />
      );
    case "columns":
      return (
        <div
          className="grid gap-3"
          style={{
            gridTemplateColumns: `repeat(${Number(block.props.count ?? 2)}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: Number(block.props.count ?? 2) }).map((_, i) => (
            <div
              key={i}
              className="flex h-24 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-xs text-[var(--text-muted)]"
            >
              Column {i + 1}
            </div>
          ))}
        </div>
      );
    case "stat":
      return (
        <div className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-4">
          <BarChart3 size={22} className="text-[var(--accent)]" />
          <div>
            <div className="text-xs uppercase text-[var(--text-muted)]">
              {block.props.label || "Label"}
            </div>
            <div className="text-2xl font-bold text-[var(--text)]">
              {block.props.value || "—"}
            </div>
          </div>
        </div>
      );
    default:
      return null;
  }
}
