import type { Element, 
              Root as HastRoot }        from "hast"
import type { Glossary }                from "./directives"
import      { toString }                from "hast-util-to-string"
import      { unified }                 from "unified"
import      { SKIP, 
              visit }                   from "unist-util-visit"
import      { remarkSanctumDirectives } from "./directives"
import      rehypeSlug                  from "rehype-slug"
import      rehypeStringify             from "rehype-stringify"
import      remarkDirective             from "remark-directive"
import      remarkGfm                   from "remark-gfm"
import      remarkParse                 from "remark-parse"
import      remarkRehype                from "remark-rehype"



export type Heading =
{
    depth: number
    id: string
    text: string
}

export type RenderedMarkdown =
{
    html: string
    headings: Heading[]
}



const HEADING_DEPTHS: Record<string, number> = { h2: 2, h3: 3 }



export async function renderMarkdown(markdown: string, glossary: Glossary): Promise<RenderedMarkdown>
{
    const headings: Heading[] = []

    const file = await unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkDirective)
        .use(remarkSanctumDirectives, { glossary })
        .use(remarkRehype)
        .use(rehypeSlug)
        .use(rehypeLabelTableCells)
        .use(rehypeWrapTables)
        .use(rehypeCollectHeadings, { headings })
        .use(rehypeStringify)
        .process(markdown)

    return { html: String(file), headings }
}



function rehypeCollectHeadings(options: { headings: Heading[] })
{
    return (tree: HastRoot) =>
    {
        visit(tree, "element", (node: Element) =>
        {
            const depth = HEADING_DEPTHS[node.tagName]

            if (depth === undefined)
            {
                return
            }

            options.headings.push({ depth, id: String(node.properties.id), text: toString(node) })
        })
    }
}



function rehypeWrapTables()
{
    return (tree: HastRoot) =>
    {
        visit(tree, "element", (node: Element, index, parent) =>
        {
            if (node.tagName !== "table" || parent === undefined || index === undefined)
            {
                return
            }

            parent.children[index] =
            {
                type: "element",
                tagName: "table-scroll",
                properties: { tabindex: 0 },
                children: [node],
            }

            return [SKIP, index + 1]
        })
    }
}



function rehypeLabelTableCells()
{
    return (tree: HastRoot) =>
    {
        visit(tree, "element", (node: Element) =>
        {
            if (node.tagName !== "table")
            {
                return
            }

            labelTableRows(node)
        })
    }
}



function labelTableRows(table: Element)
{
    const [header_row, ...body_rows] = collectElements(table, "tr")

    if (header_row === undefined)
    {
        return
    }

    const header_labels = collectElements(header_row, "th").map(cell => toString(cell).trim())

    for (const row of body_rows)
    {
        labelTableRow(row, header_labels)
    }
}



function labelTableRow(row: Element, header_labels: string[])
{
    const cells = collectElements(row, "td")
    const is_group_row = cells.slice(1).every(cell => toString(cell).trim() === "")

    if (is_group_row)
    {
        row.properties.dataGroup = true
        return
    }

    cells.forEach((cell, index) =>
    {
        const label = header_labels[index]

        if (index === 0 || label === undefined || label === "")
        {
            return
        }

        cell.properties.dataLabel = label
    })
}



function collectElements(root: Element, tag_name: string): Element[]
{
    const elements: Element[] = []

    visit(root, "element", (node: Element) =>
    {
        if (node.tagName === tag_name)
        {
            elements.push(node)
        }
    })

    return elements
}
