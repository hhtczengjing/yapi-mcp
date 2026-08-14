import { YApiInterface, YApiProject, YApiCategory } from "../types/yapi.js";

export function formatInterface(iface: YApiInterface): string {
  const lines: string[] = [
    `# ${iface.title}`,
    "",
    `**Path:** \`${iface.method} ${iface.path}\``,
    `**Status:** ${iface.status}`,
    `**ID:** ${iface._id}`,
    `**Category ID:** ${iface.catid}`,
    `**Last Updated:** ${new Date(iface.up_time * 1000).toISOString()}`,
    "",
  ];

  if (iface.desc) {
    lines.push(`**Description:** ${iface.desc}`, "");
  }

  if (iface.tag && iface.tag.length > 0) {
    lines.push(`**Tags:** ${iface.tag.join(", ")}`, "");
  }

  // Request section
  lines.push("## Request");
  if (iface.req_headers && iface.req_headers.length > 0) {
    lines.push("### Headers");
    for (const header of iface.req_headers) {
      lines.push(
        `- **${header.name}** ${header.required === "1" ? "(required)" : ""}: ${
          header.desc
        }`
      );
    }
    lines.push("");
  }

  if (iface.req_query && iface.req_query.length > 0) {
    lines.push("### Query Parameters");
    for (const param of iface.req_query) {
      lines.push(
        `- **${param.name}** ${param.required === "1" ? "(required)" : ""}: ${
          param.desc
        }`
      );
    }
    lines.push("");
  }

  if (iface.req_body_type && iface.req_body_form) {
    lines.push("### Body");
    lines.push(`Type: ${iface.req_body_type}`);
    if (iface.req_body_form.length > 0) {
      for (const field of iface.req_body_form) {
        lines.push(
          `- **${field.name}** (${field.type}) ${
            field.required === "1" ? "(required)" : ""
          }: ${field.desc}`
        );
      }
    }
    lines.push("");
  }

  if (iface.req_body_other) {
    lines.push("### Raw Body");
    lines.push("```");
    lines.push(iface.req_body_other);
    lines.push("```");
    lines.push("");
  }

  // Response section
  if (iface.res_body) {
    lines.push("## Response");
    lines.push(`Type: ${iface.res_body_type || "json"}`);
    lines.push("```");
    try {
      const parsed = JSON.parse(iface.res_body);
      lines.push(JSON.stringify(parsed, null, 2));
    } catch {
      lines.push(iface.res_body);
    }
    lines.push("```");
  }

  return lines.join("\n");
}

export function formatProject(project: YApiProject): string {
  return [
    `# ${project.name}`,
    "",
    `**Base Path:** \`${project.basePath}\``,
    `**ID:** ${project._id}`,
    project.desc ? `**Description:** ${project.desc}` : "",
    `**Owner:** ${project.ownerName || project.owner}`,
    `**Categories Enabled:** ${project.cat_enabled}`,
    `**Created:** ${new Date(project.add_time * 1000).toISOString()}`,
    `**Last Updated:** ${new Date(project.up_time * 1000).toISOString()}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function formatCategory(category: YApiCategory): string {
  return [
    `# ${category.name}`,
    "",
    `**ID:** ${category._id}`,
    `**Project ID:** ${category.project_id}`,
    category.desc ? `**Description:** ${category.desc}` : "",
    `**Index:** ${category.index}`,
    `**Created:** ${new Date(category.add_time * 1000).toISOString()}`,
  ]
    .filter(Boolean)
    .join("\n");
}
