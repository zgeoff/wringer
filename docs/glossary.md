# Glossary

Look up the terms you meet while checking an app with wringer. The terms for configuring wringer
come first. Follow the links for the rules behind each term.

## Registry

You configure wringer for your repo in the registry. Wringer adds its built-in [commands](#command)
to yours. [Overview](./architecture/overview.md#request-flow)

## Target

Choose a target for the app you want to check. Wringer starts the app on a launch target and
connects to a running deployment on an attach target.
[Overview](./architecture/overview.md#processes-and-hosts)

## Driver

You use a driver to reach or observe the app through one protocol or tool. Configure it on each
target where you use it. [Drivers](./architecture/overview.md#command-results)

## Command

You request one operation per CLI invocation. Some commands need an active [run](#run), while others
can read records after it ends. [Overview](./architecture/overview.md#request-flow)

## Action

You define a named repo operation and call it under `action`. Wringer checks access the same way it
does for other repo commands. [Access](./architecture/target-access.md#command-admission)

## Feature

You register a named part of the app as a feature. You can run commands with no feature selected.
[Coverage](./architecture/verification-records.md#verdict-coverage)

## Map

You read a map to learn how one feature behaves and how to check it. You choose which checks to
make. [Features](./architecture/overview.md#request-flow)

## Run

You work on one target across commands in a run. A run can stay current after it ends.
[Runs](./architecture/run-ownership.md)

## Warning

Wringer flags conditions that need attention with warnings. Warnings leave the outcome and exit code
alone. [Results](./architecture/overview.md#command-results)

## Doctor

You run `doctor` to check and record a run's health. Commands that expect a pass warn about missing
or failed results. [Results](./architecture/overview.md#command-results)

## Evidence

Wringer records supporting material such as screenshots with a hash of the stored bytes. Evidence
stays local until an allowed upload. [Evidence](./architecture/publishing.md#evidence-identity)

## Verdict

You record what you checked or could not reach for one feature. Wringer ties your judgment to a span
of the run log. [Verdicts](./architecture/verification-records.md#verdict-coverage)

## Report

You read a report for each feature's latest readable verdict on the current branch. You can build it
after the run ends. [Reports](./architecture/verification-records.md#verdicts-in-the-report)
