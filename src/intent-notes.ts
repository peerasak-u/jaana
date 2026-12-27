import packed from "../resources/intent-model.json";
import { createNoteReader, type NoteModel, type NoteReader } from "./notes/model";
import { unpack } from "./notes/intent/packed";
import { reader } from "./notes/intent/reader";

let model: ReturnType<typeof unpack> | undefined;

/** Opt-in Thai courier intent filtering. Requires Thai Intl.Segmenter word support. */
export function createIntentNoteReader(notes: NoteModel): NoteReader {
	model ??= unpack(packed.data);
	return reader(model, createNoteReader(notes));
}
