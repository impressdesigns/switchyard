/**
 * The site's one stylesheet, put together from the tokens, the base rules
 * and each component's own file. It is small enough to send with every page.
 */

import artifacts from "../components/Artifacts.css?inline";
import avatar from "../components/Avatar.css?inline";
import board from "../components/Board.css?inline";
import controls from "../components/Controls.css?inline";
import facts from "../components/Facts.css?inline";
import icon from "../components/Icon.css?inline";
import itemTable from "../components/ItemTable.css?inline";
import layout from "../components/Layout.css?inline";
import linked from "../components/Linked.css?inline";
import panel from "../components/Panel.css?inline";
import pill from "../components/Pill.css?inline";
import progress from "../components/Progress.css?inline";
import prose from "../components/Prose.css?inline";
import roadmap from "../components/Roadmap.css?inline";
import rows from "../components/Rows.css?inline";
import side from "../components/Side.css?inline";
import state from "../components/State.css?inline";
import timeline from "../components/Timeline.css?inline";
import who from "../components/Who.css?inline";
import write from "../components/Write.css?inline";
import issue from "../pages/Issue.css?inline";
import list from "../pages/List.css?inline";
import problem from "../pages/Problem.css?inline";
import profile from "../pages/Profile.css?inline";
import project from "../pages/Project.css?inline";
import projectOverview from "../pages/ProjectOverview.css?inline";
import pullRequest from "../pages/PullRequest.css?inline";
import signIn from "../pages/SignIn.css?inline";
import base from "./base.css?inline";
import tokens from "./tokens.css?inline";

export const stylesheet = [
  tokens,
  base,
  layout,
  panel,
  rows,
  facts,
  pill,
  avatar,
  icon,
  state,
  progress,
  controls,
  board,
  itemTable,
  roadmap,
  side,
  prose,
  timeline,
  linked,
  artifacts,
  issue,
  list,
  project,
  projectOverview,
  pullRequest,
  signIn,
  who,
  write,
  profile,
  problem,
].join("\n");
