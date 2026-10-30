import { MailIcon } from "lucide-react"

import { site } from "@/shared/config/site"

import { helpTopics } from "../lib/topics"
import { TopicNav } from "./topic-nav"

const topicLinks = helpTopics.map(({ id, title }) => ({ id, title }))

/**
 * The public Help Center: a topic menu with scroll spy beside the guides.
 * The header keeps clear of the marketing layout's llama on the right,
 * and the bottom padding leaves the footer llamas room below the text.
 */
export function HelpCenterView() {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-16 pb-24 sm:px-6 sm:pt-20 md:px-8 lg:pb-80">
      <header className="flex max-w-3xl flex-col gap-3 lg:pr-48">
        <p className="text-sm font-medium text-muted-foreground">Help Center</p>
        <h1 className="text-4xl font-semibold tracking-tight text-balance">
          How can we help?
        </h1>
        <p className="text-lg text-muted-foreground">
          Everything you need to go from a screen recording to a product video
          that sells, one topic at a time.
        </p>
      </header>

      {/* minmax(0, 1fr) on phones too: an auto column would grow to the
          width of the topic chips and push the cards off screen. */}
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-8 lg:mt-14 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-14">
        <TopicNav topics={topicLinks} />

        <div className="flex min-w-0 flex-col gap-14">
          {helpTopics.map((topic) => (
            <section
              key={topic.id}
              id={topic.id}
              aria-labelledby={`${topic.id}-heading`}
              className="scroll-mt-32 lg:scroll-mt-24"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background">
                  <topic.icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h2
                    id={`${topic.id}-heading`}
                    className="text-2xl font-semibold tracking-tight"
                  >
                    {topic.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {topic.summary}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-col divide-y rounded-lg border bg-card">
                {topic.articles.map((article) => (
                  <article key={article.question} className="p-5 sm:p-6">
                    <h3 className="font-semibold">{article.question}</h3>
                    <div className="mt-2 leading-7 text-muted-foreground [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_kbd]:rounded [&_kbd]:border [&_kbd]:bg-muted [&_kbd]:px-1.5 [&_kbd]:font-mono [&_kbd]:text-xs [&_kbd]:text-foreground [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_p+p]:mt-3 [&_p+ul]:mt-3 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-6 [&_ul+p]:mt-3">
                      {article.answer}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}

          <section className="flex flex-col items-start gap-3 rounded-lg border bg-muted/40 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold">Still stuck?</h2>
              <p className="text-sm text-muted-foreground">
                Write to us and we&apos;ll get back to you.
              </p>
            </div>
            <a
              href={`mailto:${site.email}`}
              className="inline-flex items-center gap-2 text-sm font-medium underline-offset-4 hover:underline"
            >
              <MailIcon className="size-4" aria-hidden />
              {site.email}
            </a>
          </section>
        </div>
      </div>
    </div>
  )
}
