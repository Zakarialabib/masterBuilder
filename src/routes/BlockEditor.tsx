import { useState } from "react";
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
import { Type, Image, Square, Heading, GripVertical, Trash2, LayoutTemplate, Download, Upload } from "lucide-react";
import { useRef } from "react";
import { downloadBundle, importBundle, type AssetBundle } from "@/lib/assets";

type BlockType = "heading" | "text" | "image" | "button";

interface Block {
  id: string;
  type: BlockType;
  props: Record<string, string>;
}

const palette: { type: BlockType; label: string; icon: typeof Type }[] = [
  { type: "heading", label: "Heading", icon: Heading },
  { type: "text", label: "Text", icon: Type },
  { type: "image", label: "Image", icon: Image },
  { type: "button", label: "Button", icon: Square },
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
      mkBlock("t1", "heading", { text: "Welcome" } as Record<string, string>),
      mkBlock("t2", "text", { text: "A portable block-built page." } as Record<string, string>),
      mkBlock("t3", "button", { text: "Get started" } as Record<string, string>),
    ],
  },
  {
    name: "Hero + Image",
    blocks: [
      mkBlock("t1", "heading", { text: "Hero" } as Record<string, string>),
      mkBlock("t2", "image", { src: "https://picsum.photos/1920/1080" } as Record<string, string>),
    ],
  },
];

let counter = 100;
const nextId = () => `b${counter++}`;

export function BlockEditor() {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const sensors = useSensors(useSensor(PointerSensor));
  const fileRef = useRef<HTMLInputElement>(null);

  const addBlock = (type: BlockType) => {
    const props: Record<string, string> =
      type === "image"
        ? { src: "https://picsum.photos/800/400" }
        : type === "button"
        ? { text: "Click me" }
        : { text: type === "heading" ? "Heading" : "Some text" };
    setBlocks((p) => [...p, { id: nextId(), type, props }]);
  };

  const loadTemplate = (t: { blocks: Block[] }) =>
    setBlocks(
      t.blocks.map(
        (b): Block => ({ id: nextId(), type: b.type, props: { ...b.props } })
      )
    );

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setBlocks((p) => {
      const from = p.findIndex((b) => b.id === active.id);
      const to = p.findIndex((b) => b.id === over.id);
      return arrayMove(p, from, to);
    });
  };

  const updateProp = (id: string, key: string, value: string) =>
    setBlocks((p) => p.map((b) => (b.id === id ? { ...b, props: { ...b.props, [key]: value } } : b)));

  const remove = (id: string) => setBlocks((p) => p.filter((b) => b.id !== id));

  const onExport = () => {
    const bundle: AssetBundle = {
      format: 1,
      name: "page-export",
      templates: [{ id: "page", name: "Page", tier: "free", blocks: blocks.map((b) => ({
        id: b.id,
        kind: b.type[0].toUpperCase() + b.type.slice(1),
        props: b.props,
        children: [],
      })) }],
      meta: {},
    };
    downloadBundle(bundle, "master-page.json");
  };

  const onImportFile = async (file: File) => {
    try {
      const bundle = await importBundle(file);
      const tpl = bundle.templates[0];
      if (tpl) {
        setBlocks(
          tpl.blocks.map((b): Block => ({
            id: b.id,
            type: (String(b.kind).toLowerCase() as BlockType),
            props: { ...b.props },
          }))
        );
      }
    } catch {
      /* toast already shown by importBundle */
    }
  };

  const onImportClick = () => fileRef.current?.click();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Block Editor</h1>
      <p className="text-sm text-neutral-400">
        Drag-and-drop page builder. Blocks serialize to JSON — the same model
        Simple-Signage / smeMaster pages will use (see docs/DEVELOPER-GUIDE §Block-Editor).
      </p>

      <div className="flex items-center gap-2">
        <button
          onClick={onExport}
          className="flex items-center gap-1 rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm hover:border-neutral-500"
        >
          <Download size={16} /> Export
        </button>
        <button
          onClick={onImportClick}
          className="flex items-center gap-1 rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm hover:border-neutral-500"
        >
          <Upload size={16} /> Import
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* palette */}
        <div className="space-y-3">
          <div>
            <div className="mb-2 text-sm font-medium text-neutral-300">Blocks</div>
            <div className="space-y-2">
              {palette.map((p) => (
                <button
                  key={p.type}
                  onClick={() => addBlock(p.type)}
                  className="flex w-full items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/40 px-3 py-2 text-sm hover:border-neutral-600"
                >
                  <p.icon size={16} /> {p.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-neutral-300">
              <LayoutTemplate size={16} /> Templates
            </div>
            <div className="space-y-2">
              {templates.map((t) => (
                <button
                  key={t.name}
                  onClick={() => loadTemplate(t)}
                  className="w-full rounded-md border border-neutral-800 bg-neutral-900/40 px-3 py-2 text-left text-sm hover:border-neutral-600"
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* canvas */}
        <div className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 lg:col-span-3">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-3">
                {blocks.length === 0 && (
                  <p className="text-neutral-600">Drag blocks or pick a template.</p>
                )}
                {blocks.map((b) => (
                  <SortableBlock key={b.id} block={b} onProp={updateProp} onRemove={remove} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      </div>
    </div>
  );
}

function SortableBlock({
  block,
  onProp,
  onRemove,
}: {
  block: Block;
  onProp: (id: string, key: string, value: string) => void;
  onRemove: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: block.id,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-md border border-neutral-700 bg-neutral-800/40 p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs uppercase text-neutral-400">
          <button {...attributes} {...listeners} className="cursor-grab">
            <GripVertical size={14} />
          </button>
          {block.type}
        </span>
        <button onClick={() => onRemove(block.id)} className="text-red-400 hover:text-red-300">
          <Trash2 size={14} />
        </button>
      </div>

      {block.type === "heading" && (
        <input
          value={block.props.text ?? ""}
          onChange={(e) => onProp(block.id, "text", e.target.value)}
          className="w-full bg-transparent text-xl font-bold outline-none"
        />
      )}
      {block.type === "text" && (
        <textarea
          value={block.props.text ?? ""}
          onChange={(e) => onProp(block.id, "text", e.target.value)}
          className="w-full bg-transparent outline-none"
          rows={2}
        />
      )}
      {block.type === "image" && (
        <div>
          <img src={block.props.src} alt="" className="mb-2 max-h-40 rounded" />
          <input
            value={block.props.src ?? ""}
            onChange={(e) => onProp(block.id, "src", e.target.value)}
            className="w-full rounded bg-neutral-800 px-2 py-1 text-sm outline-none"
          />
        </div>
      )}
      {block.type === "button" && (
        <button className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium">
          {block.props.text}
        </button>
      )}
    </div>
  );
}
