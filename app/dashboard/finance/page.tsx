import FinanceClient from "./FinanceClient";
import { RecordContextPanel } from "@/components/notes-tasks/RecordContextPanel";
import { RecordEventsPanel } from "@/components/calendar/RecordEventsPanel";

export default function FinancePage() {
    return (
        <div className="relative z-10 w-full space-y-6">
            <FinanceClient />
            <RecordContextPanel recordType="finance" compact />
            <RecordEventsPanel recordType="finance" compact />
        </div>
    );
}
