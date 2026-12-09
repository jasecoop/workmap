import { CompanyProcesses } from "./CompanyProcesses";
import { WorkflowList } from "./Processes";
import "./processes.css";

// Where every map lives: the main business map, which zooms into each
// workflow, with all workflows listed beneath it.
export function WorkMaps() {
  return (
    <div className="work-maps-page">
      <div className="work-maps-map">
        <CompanyProcesses />
      </div>
      <WorkflowList />
    </div>
  );
}
