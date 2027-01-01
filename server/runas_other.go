//go:build !unix

package main

import "errors"

// runAs is for the container, which is always Linux.
func runAs([]string) error { return errors.New("run-as works only on Linux and macOS") }
