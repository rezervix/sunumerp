import FinanceClient from "./FinanceClient";
import { RecordContextPanel } from "@/components/notes-tasks/RecordContextPanel";

export default function FinancePage() {
    return (
        <div className="relative z-10 w-full space-y-6">
            <FinanceClient />
            <RecordContextPanel recordType="finance" compact />
        </div>
    );
}
