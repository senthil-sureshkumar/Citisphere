#!/usr/bin/env python3
"""Generate JPA entities, enums and empty repositories from apps/api/prisma/schema.prisma.

The Prisma schema stays the single source of truth for the database while both backends exist.
Entities and enums are always regenerated; a repository file is only created when it does not exist yet,
so hand-written query methods are never overwritten.

Usage (from apps/api-java):  python3 tools/generate_entities.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = ROOT.parent / "api" / "prisma" / "schema.prisma"
BASE = ROOT / "src" / "main" / "java" / "com" / "citisphere" / "core"
PKG = "com.citisphere.core"
SCALARS = {"String", "Int", "Boolean", "DateTime", "Decimal", "Json", "Float", "BigInt"}
JAVA_KEYWORDS = {"abstract", "class", "default", "enum", "final", "new", "package", "private", "public", "static",
                 "switch", "this", "throw", "try", "void", "interface", "native", "return", "short", "long"}

text = SCHEMA.read_text()
text = re.sub(r"//.*", "", text)

enums = {}
for m in re.finditer(r"^enum\s+(\w+)\s*\{(.*?)^\}", text, re.M | re.S):
    enums[m.group(1)] = re.findall(r"^\s*(\w+)", m.group(2), re.M)

models = {}
for m in re.finditer(r"^model\s+(\w+)\s*\{(.*?)^\}", text, re.M | re.S):
    models[m.group(1)] = m.group(2)

FIELD = re.compile(r"^\s+(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$")


def parse(name, body):
    fields = []
    table = name
    for line in body.splitlines():
        line = line.rstrip()
        if not line.strip():
            continue
        tm = re.match(r"\s*@@map\(\"(\w+)\"\)", line)
        if tm:
            table = tm.group(1)
            continue
        if line.strip().startswith("@@"):
            continue
        fm = FIELD.match(line)
        if not fm:
            continue
        fname, ftype, is_list, optional, attrs = fm.groups()
        if ftype in models:  # relation field: we keep only the foreign key columns
            continue
        if ftype not in SCALARS and ftype not in enums:
            continue
        dm = re.search(r"@default\(((?:[^()]|\([^()]*\))*)\)", attrs)
        fields.append({
            "name": fname, "type": ftype, "list": bool(is_list), "optional": bool(optional),
            "id": "@id" in attrs, "updated": "@updatedAt" in attrs, "date": "@db.Date" in attrs,
            "default": dm.group(1).strip() if dm else None,
        })
    return table, fields


def java_type(f):
    t = f["type"]
    if f["list"]:
        return "String[]"
    if t == "String":
        return "String"
    if t == "Int":
        return "Integer" if f["optional"] else "int"
    if t == "Boolean":
        return "Boolean" if f["optional"] else "boolean"
    if t == "DateTime":
        return "LocalDate" if f["date"] else "Instant"
    if t == "Decimal":
        return "BigDecimal"
    if t == "Json":
        return "JsonNode"
    if t == "Float":
        return "Double" if f["optional"] else "double"
    if t == "BigInt":
        return "Long"
    return t  # enum


def initializer(f):
    d = f["default"]
    if d is None or f["optional"] or f["list"]:
        return ""
    if f["type"] == "Int":
        return f" = {d}" if re.fullmatch(r"-?\d+", d) else ""
    if f["type"] == "Boolean":
        return f" = {d}" if d in ("true", "false") else ""
    if f["type"] == "Decimal":
        return f' = new BigDecimal("{d}")' if re.fullmatch(r"-?[\d.]+", d) else ""
    if f["type"] == "String":
        return f" = {d}" if d.startswith('"') else ""
    if f["type"] in enums and re.fullmatch(r"\w+", d):
        return f" = {f['type']}.{d}"
    return ""


def cap(s):
    return s[0].upper() + s[1:]


def write(path, content, only_if_missing=False):
    if only_if_missing and path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)


# ---------------------------------------------------------------- enums
for name, values in enums.items():
    body = ",\n    ".join(values)
    write(BASE / "domain" / f"{name}.java", f"package {PKG}.domain;\n\npublic enum {name} {{\n    {body}\n}}\n")

# ---------------------------------------------------------------- entities
generated = []
for name, body in models.items():
    table, fields = parse(name, body)
    tenant = any(f["name"] == "organizationId" and f["type"] == "String" and not f["optional"] for f in fields)
    own = [f for f in fields if not (tenant and f["name"] == "organizationId")]
    imports = {"jakarta.persistence.Column", "jakarta.persistence.Entity", "jakarta.persistence.Table"}
    for f in own:
        jt = java_type(f)
        if f["id"]:
            imports.add("jakarta.persistence.Id")
        if f["type"] in enums:
            imports |= {"jakarta.persistence.EnumType", "jakarta.persistence.Enumerated",
                        "org.hibernate.annotations.JdbcTypeCode", "org.hibernate.type.SqlTypes"}
        if jt == "Instant":
            imports.add("java.time.Instant")
        if jt == "LocalDate":
            imports.add("java.time.LocalDate")
        if jt == "BigDecimal":
            imports.add("java.math.BigDecimal")
        if jt == "JsonNode":
            imports |= {"com.fasterxml.jackson.databind.JsonNode", "org.hibernate.annotations.JdbcTypeCode",
                        "org.hibernate.type.SqlTypes"}
        if jt == "String[]":
            imports |= {"org.hibernate.annotations.JdbcTypeCode", "org.hibernate.type.SqlTypes"}
    has_lifecycle = any(f["id"] or f["updated"] or (f["default"] == "now()") for f in own)
    if has_lifecycle:
        imports |= {"jakarta.persistence.PrePersist", "jakarta.persistence.PreUpdate"}
        if any(f["id"] for f in own):
            imports.add(f"{PKG}.common.Ids")
        if any(f["updated"] or f["default"] == "now()" for f in own):
            imports.add("java.time.Instant")
    extends = " extends TenantScoped" if tenant else ""
    out = [f"package {PKG}.domain;", ""]
    out += [f"import {i};" for i in sorted(imports)]
    out += ["", "/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */",
            "@Entity", f'@Table(name = "{table}")', f"public class {name}{extends} {{", ""]
    for f in own:
        jt = java_type(f)
        fname = f["name"] + "_" if f["name"] in JAVA_KEYWORDS else f["name"]
        if f["id"]:
            out.append("    @Id")
        if f["type"] in enums:
            out.append("    @Enumerated(EnumType.STRING)")
            out.append("    @JdbcTypeCode(SqlTypes.NAMED_ENUM)")
        if jt == "JsonNode":
            out.append("    @JdbcTypeCode(SqlTypes.JSON)")
        if jt == "String[]":
            out.append("    @JdbcTypeCode(SqlTypes.ARRAY)")
        nullable = "true" if f["optional"] else "false"
        out.append(f'    @Column(name = "{f["name"]}", nullable = {nullable})')
        out.append(f"    private {jt} {fname}{initializer(f)};")
        out.append("")
    out.append(f"    public {name}() {{")
    out.append("    }")
    out.append("")
    if has_lifecycle:
        out.append("    @PrePersist")
        out.append("    void prePersist() {")
        out.append("        Instant now = Instant.now();") if any(f["updated"] or f["default"] == "now()" for f in own) else None
        for f in own:
            fname = f["name"] + "_" if f["name"] in JAVA_KEYWORDS else f["name"]
            if f["id"]:
                out.append(f"        if ({fname} == null) {fname} = Ids.newId();")
            elif f["default"] == "now()" and f["type"] == "DateTime":
                out.append(f"        if ({fname} == null) {fname} = now;")
            elif f["updated"]:
                out.append(f"        {fname} = now;")
        out.append("    }")
        out.append("")
        ups = [f for f in own if f["updated"]]
        if ups:
            out.append("    @PreUpdate")
            out.append("    void preUpdate() {")
            for f in ups:
                out.append(f"        {f['name']} = Instant.now();")
            out.append("    }")
            out.append("")
    for f in own:
        jt = java_type(f)
        fname = f["name"] + "_" if f["name"] in JAVA_KEYWORDS else f["name"]
        prefix = "is" if jt == "boolean" else "get"
        out.append(f"    public {jt} {prefix}{cap(f['name'])}() {{ return {fname}; }}")
        out.append(f"    public void set{cap(f['name'])}({jt} value) {{ this.{fname} = value; }}")
    out.append("}")
    # generated entities only reference JsonNode/BigDecimal when needed; drop unused imports
    code = "\n".join(l for l in out if l is not None) + "\n"
    write(BASE / "domain" / f"{name}.java", code)
    write(BASE / "repository" / f"{name}Repository.java",
          f"package {PKG}.repository;\n\nimport {PKG}.domain.{name};\nimport org.springframework.data.jpa.repository.JpaRepository;\n\n"
          f"public interface {name}Repository extends JpaRepository<{name}, String> {{\n}}\n", only_if_missing=True)
    generated.append(name)

print(f"{len(enums)} enums, {len(generated)} entities generated from {SCHEMA}", file=sys.stderr)
