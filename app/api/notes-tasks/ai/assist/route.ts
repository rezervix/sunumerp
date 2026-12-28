import { NextResponse } from "next/server"
import {
  requireNotesContext,
  requireNotesOrTodosContext,
  requireTodosContext,
} from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  answerNaturalLanguageQueryWithAi,
  assistMeetingNoteWithAi,
  extractActionItemsWithAi,
  parseNaturalLanguageTaskWithAi,
  suggestTaskFieldsWithAi,
  summarizeNoteWithAi,
  summarizeRecordContextWithAi,
} from "@/lib/notes-tasks/ai/aiService"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const purpose = String(body.purpose || "")

    if (purpose === "note_summarize") {
      const auth = await requireNotesContext("read")
      if (auth instanceof NextResponse) return auth
      const result = await summarizeNoteWithAi(auth.ctx, {
        noteId: String(body.noteId || ""),
        allowConfidentialSend: Boolean(body.allowConfidentialSend),
      })
      return NextResponse.json(result)
    }

    if (purpose === "note_extract_actions") {
      const auth = await requireNotesContext("read")
      if (auth instanceof NextResponse) return auth
      const result = await extractActionItemsWithAi(auth.ctx, {
        noteId: body.noteId ? String(body.noteId) : undefined,
        rawText: body.rawText ? String(body.rawText) : undefined,
        allowConfidentialSend: Boolean(body.allowConfidentialSend),
      })
      return NextResponse.json(result)
    }

    if (purpose === "nl_create_task") {
      const auth = await requireTodosContext("create")
      if (auth instanceof NextResponse) return auth
      const result = await parseNaturalLanguageTaskWithAi(auth.ctx, {
        sentence: String(body.sentence || ""),
      })
      return NextResponse.json(result)
    }

    if (purpose === "task_suggest") {
      const auth = await requireTodosContext("read")
      if (auth instanceof NextResponse) return auth
      const result = await suggestTaskFieldsWithAi(auth.ctx, {
        todoId: body.todoId ? String(body.todoId) : undefined,
        title: body.title ? String(body.title) : undefined,
        description: body.description ? String(body.description) : undefined,
        recordType: body.recordType ?? null,
      })
      return NextResponse.json(result)
    }

    if (purpose === "record_context_summary") {
      const auth = await requireNotesOrTodosContext("read")
      if (auth instanceof NextResponse) return auth
      const result = await summarizeRecordContextWithAi(auth.ctx, {
        recordType: body.recordType,
        recordId: String(body.recordId || ""),
        allowConfidentialSend: Boolean(body.allowConfidentialSend),
      })
      return NextResponse.json(result)
    }

    if (purpose === "nl_query") {
      const auth = await requireNotesOrTodosContext("read")
      if (auth instanceof NextResponse) return auth
      const result = await answerNaturalLanguageQueryWithAi(auth.ctx, {
        question: String(body.question || ""),
      })
      return NextResponse.json(result)
    }

    if (purpose === "meeting_note_assist") {
      const auth = await requireNotesContext("create")
      if (auth instanceof NextResponse) return auth
      const result = await assistMeetingNoteWithAi(auth.ctx, {
        meetingTitle: String(body.meetingTitle || "Toplantı Notu"),
        transcriptOrNotes: String(body.transcriptOrNotes || ""),
        meetingId: body.meetingId ? String(body.meetingId) : null,
      })
      return NextResponse.json(result)
    }

    throw new NotesTasksDomainError("Desteklenmeyen yapay zeka işlem amacı.", 400)
  } catch (error) {
    return handleNotesTasksError(error, "Yapay zeka önerisi oluşturulamadı.")
  }
}
