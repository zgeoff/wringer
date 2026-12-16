# Glossary

Your repo declares its targets, drivers and features in a registry. An agent checks a feature during
a run, then records a verdict that the report shows on the pull request. Each term below links the
doc that explains it.

## Registry

You configure wringer for your repo in the registry. Wringer adds its built-in [commands](#command)
to yours. [Overview](./architecture/overview.md#request-flow)

## Target

Choose a target for the app you want to check. Wringer starts the app on a launch target, and uses
an app that is already running on an attach target.
[Overview](./architecture/overview.md#processes-and-hosts)

## Driver

A driver reaches or observes the app through one protocol or tool, such as a browser or HTTP.
Configure it on each target that uses it. [Overview](./architecture/overview.md#processes-and-hosts)

## Command

A command is one operation of the verify CLI, built in, from a driver or from your repo. Some
commands need an active [run](#run). Others read records after the run ends.
[Overview](./architecture/overview.md#request-flow)

## Action

You define a named repo operation and call it under `action`. Wringer checks access the same way it
does for other repo commands. [Access](./architecture/target-access.md#command-admission)

## Feature

You register a named part of the app as a feature. You can run commands with no feature selected.
[Coverage](./architecture/verification-records.md#verdict-coverage)

## Map

You read a map to learn how one feature behaves and how to check it. You choose which checks to
make. [Write a map](../packages/gunshi/guide/create.md#write-a-map)

## Run

In a run, you work on the same target across commands. A run can stay current after it ends.
[Runs](./architecture/run-ownership.md)

## Warning

During a run, wringer warns you about conditions that need attention. A warning leaves the outcome
and exit code unchanged. [Results](./architecture/overview.md#command-results)

## Doctor

Run `doctor` to check and record a run's health. If a command expects `doctor` to pass, Wringer
warns you when the result is missing or failed.
[Results](./architecture/overview.md#command-results)

## Evidence

Wringer records supporting material such as screenshots along with a hash of the stored bytes.
Evidence stays local until Wringer uploads it with permission.
[Evidence](./architecture/publishing.md#evidence-identity)

## Verdict

You record what you checked or could not reach for one feature. Wringer links it to the commands it
covers. [Verdicts](./architecture/verification-records.md#verdict-coverage)

## Report

Read the report to find each feature's latest readable verdict on the current branch, or on a
detached `HEAD`. You can build the report after the run ends.
[Reports](./architecture/verification-records.md#verdicts-in-the-report)
